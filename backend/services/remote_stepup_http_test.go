package services

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"konnekt/backend/models"
)

// POST /api/stepup (#529, #531) against agent_docs/SECURITY_CHECKLIST.md § S8.

// listenerStepUpAuth is an authorizer with the step-up half, whose check
// answers with whatever the test set. The session comes from a header so one
// service can serve two browsers.
type listenerStepUpAuth struct {
	mu       sync.Mutex
	wait     time.Duration
	err      error
	stepUp   bool
	checks   int
	password string
	code     string
	// onCheck runs inside the check, before it answers.
	onCheck func()
}

const testSessionHeader = "X-Test-Session"

func (a *listenerStepUpAuth) Authorize(r *http.Request) (RemoteSession, error) {
	id := r.Header.Get(testSessionHeader)
	if id == "" {
		id = "s1"
	}
	return RemoteSession{ID: id, Device: "phone-" + id}, nil
}

func (a *listenerStepUpAuth) AuthenticatorState() models.AuthenticatorState {
	return models.AuthenticatorState{StepUp: a.stepUp}
}

func (a *listenerStepUpAuth) CheckStepUp(_ RemoteSession, password, code string) (time.Duration, error) {
	a.mu.Lock()
	a.checks++
	a.password, a.code = password, code
	hook, wait, err := a.onCheck, a.wait, a.err
	a.mu.Unlock()
	if hook != nil {
		hook()
	}
	return wait, err
}

func (a *listenerStepUpAuth) checkCount() int {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.checks
}

type listenerFixture struct {
	t         *testing.T
	s         *RemoteService
	target    *remoteTarget
	approvals *RemoteApprovals
	auth      *listenerStepUpAuth
	h         http.Handler
}

func newListenerFixture(t *testing.T) *listenerFixture {
	t.Helper()
	s, target := newTestRemote(t)
	approvals := NewRemoteApprovals()
	s.dispatcher.SetApprover(approvals.Ask)
	s.SetApprovals(approvals)
	auth := &listenerStepUpAuth{stepUp: true}
	s.SetAuthorizer(auth)
	return &listenerFixture{t: t, s: s, target: target, approvals: approvals, auth: auth, h: s.Handler()}
}

// call sends an RPC as a session and returns its eventual response. The
// handler blocks on the approval, as it does behind the listener.
func (f *listenerFixture) call(session, body string) <-chan *httptest.ResponseRecorder {
	r := rpcRequest("", body)
	r.Header.Set(testSessionHeader, session)
	done := make(chan *httptest.ResponseRecorder, 1)
	go func() { done <- do(f.h, r) }()
	return done
}

func (f *listenerFixture) stepUp(session, body string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(http.MethodPost, "/api/stepup", strings.NewReader(body))
	r.Host = testHost
	r.Header.Set("Origin", "http://"+testHost)
	r.Header.Set("Content-Type", "application/json")
	r.Header.Set(testSessionHeader, session)
	return do(f.h, r)
}

func (f *listenerFixture) waitPending(n int) {
	f.t.Helper()
	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		if len(f.approvals.Pending()) == n {
			return
		}
		time.Sleep(time.Millisecond)
	}
	f.t.Fatalf("want %d waiting calls, have %d", n, len(f.approvals.Pending()))
}

func (f *listenerFixture) response(done <-chan *httptest.ResponseRecorder) *httptest.ResponseRecorder {
	f.t.Helper()
	select {
	case w := <-done:
		return w
	case <-time.After(2 * time.Second):
		f.t.Fatal("the call was never answered")
		return nil
	}
}

func (f *listenerFixture) stillWaiting(done <-chan *httptest.ResponseRecorder) {
	f.t.Helper()
	select {
	case w := <-done:
		f.t.Fatalf("the call was answered %d, want it waiting", w.Code)
	case <-time.After(30 * time.Millisecond):
	}
}

const stepUpBody = `{"password":"pw","code":"123456"}`
const dangerBody = `{"method":"Danger","args":[]}`

func TestStepUpRightCodeRunsTheWaitingCallOnce(t *testing.T) {
	f := newListenerFixture(t)
	done := f.call("s1", dangerBody)
	f.waitPending(1)
	expectStatus(t, "step-up", f.stepUp("s1", `{"password":"pw","code":" 123456 "}`), http.StatusNoContent)
	expectStatus(t, "the call", f.response(done), http.StatusOK)
	if len(f.target.calls) != 1 || f.target.calls[0] != "Danger" {
		t.Errorf("the method ran %v, want once", f.target.calls)
	}
	if f.auth.password != "pw" || f.auth.code != "123456" {
		t.Errorf("checked %q / %q, want the password and the trimmed code", f.auth.password, f.auth.code)
	}
	f.waitPending(0)
}

func TestStepUpWrongCodeLeavesTheCallWaiting(t *testing.T) {
	f := newListenerFixture(t)
	done := f.call("s1", dangerBody)
	f.waitPending(1)
	f.auth.err = ErrStepUpWrong
	w := f.stepUp("s1", stepUpBody)
	expectStatus(t, "wrong code", w, http.StatusForbidden)
	if !strings.Contains(w.Body.String(), ErrStepUpWrong.Error()) {
		t.Errorf("body %q lacks the error", w.Body.String())
	}
	f.stillWaiting(done)
	f.waitPending(1)

	f.auth.mu.Lock()
	f.auth.err = nil
	f.auth.mu.Unlock()
	expectStatus(t, "right code", f.stepUp("s1", stepUpBody), http.StatusNoContent)
	expectStatus(t, "the call", f.response(done), http.StatusOK)
	if len(f.target.calls) != 1 {
		t.Errorf("the method ran %v, want once", f.target.calls)
	}
}

func TestStepUpWithNothingWaitingIs409(t *testing.T) {
	f := newListenerFixture(t)
	w := f.stepUp("s1", stepUpBody)
	expectStatus(t, "nothing waiting", w, http.StatusConflict)
	if !strings.Contains(w.Body.String(), ErrStepUpNothingWaiting.Error()) {
		t.Errorf("body %q lacks the error", w.Body.String())
	}
	if f.auth.checkCount() != 0 {
		t.Error("a code was checked with no call to answer")
	}
}

func TestStepUpDoesNotAnswerAnotherSessionsCall(t *testing.T) {
	f := newListenerFixture(t)
	done := f.call("s2", dangerBody)
	f.waitPending(1)
	expectStatus(t, "other session", f.stepUp("s1", stepUpBody), http.StatusConflict)
	f.stillWaiting(done)
	if f.auth.checkCount() != 0 {
		t.Error("a code was checked for a call that is not this session's")
	}
	if err := f.approvals.Answer(f.approvals.Pending()[0].ID, false); err != nil {
		t.Fatal(err)
	}
	expectStatus(t, "declined", f.response(done), http.StatusForbidden)
}

func TestStepUpNeverAnswersAPromptWithoutASession(t *testing.T) {
	f := newListenerFixture(t)
	// An MCP-style prompt: device only, no session.
	asked := make(chan error, 1)
	go func() {
		asked <- f.approvals.Ask(context.Background(), RemoteApprovalRequest{Device: "local-mcp", Method: "Danger"})
	}()
	f.waitPending(1)
	expectStatus(t, "no session", f.stepUp("", stepUpBody), http.StatusConflict)
	// The stub gives an empty header the session s1, so also ask the
	// approvals directly with the empty session.
	if _, err := f.approvals.AnswerSession("", func() error { return nil }); !errors.Is(err, ErrStepUpNothingWaiting) {
		t.Errorf("an empty session answered: %v", err)
	}
	if f.auth.checkCount() != 0 {
		t.Error("a code was checked for a prompt with no session")
	}
	select {
	case err := <-asked:
		t.Fatalf("the prompt was answered: %v", err)
	case <-time.After(30 * time.Millisecond):
	}
	if err := f.approvals.Answer(f.approvals.Pending()[0].ID, false); err != nil {
		t.Fatal(err)
	}
	<-asked
}

func TestStepUpAfterTheDesktopAnsweredIs409(t *testing.T) {
	f := newListenerFixture(t)
	done := f.call("s1", dangerBody)
	f.waitPending(1)
	id := f.approvals.Pending()[0].ID
	if err := f.approvals.Answer(id, true); err != nil {
		t.Fatal(err)
	}
	expectStatus(t, "the call", f.response(done), http.StatusOK)
	expectStatus(t, "late step-up", f.stepUp("s1", stepUpBody), http.StatusConflict)
}

func TestStepUpFirstMakesTheDesktopsAnswerGone(t *testing.T) {
	f := newListenerFixture(t)
	done := f.call("s1", dangerBody)
	f.waitPending(1)
	id := f.approvals.Pending()[0].ID
	expectStatus(t, "step-up", f.stepUp("s1", stepUpBody), http.StatusNoContent)
	if err := f.approvals.Answer(id, true); !errors.Is(err, ErrRemoteApprovalGone) {
		t.Errorf("the desktop's late answer: %v, want %v", err, ErrRemoteApprovalGone)
	}
	expectStatus(t, "the call", f.response(done), http.StatusOK)
	if len(f.target.calls) != 1 {
		t.Errorf("the method ran %v, want once", f.target.calls)
	}
}

func TestStepUpLosesToADesktopAnswerDuringTheCheck(t *testing.T) {
	f := newListenerFixture(t)
	done := f.call("s1", dangerBody)
	f.waitPending(1)
	id := f.approvals.Pending()[0].ID
	f.auth.onCheck = func() {
		if err := f.approvals.Answer(id, false); err != nil {
			t.Error(err)
		}
	}
	expectStatus(t, "step-up", f.stepUp("s1", stepUpBody), http.StatusConflict)
	expectStatus(t, "the call", f.response(done), http.StatusForbidden)
	if len(f.target.calls) != 0 {
		t.Errorf("the method ran %v after the desktop declined", f.target.calls)
	}
}

func TestStepUpRunsTheCallWithItsOwnArgument(t *testing.T) {
	f := newListenerFixture(t)
	done := f.call("s1", `{"method":"DangerWith","args":["rm"]}`)
	f.waitPending(1)
	expectStatus(t, "step-up", f.stepUp("s1", stepUpBody), http.StatusNoContent)
	expectStatus(t, "the call", f.response(done), http.StatusOK)
	if len(f.target.calls) != 1 || f.target.calls[0] != "DangerWith:rm" {
		t.Errorf("the method ran %v, want the call as sent", f.target.calls)
	}
}

func TestStepUpBackoffAnswers429WithRetryAfter(t *testing.T) {
	f := newListenerFixture(t)
	done := f.call("s1", dangerBody)
	f.waitPending(1)
	f.auth.wait, f.auth.err = 2500*time.Millisecond, ErrStepUpWrong
	w := f.stepUp("s1", stepUpBody)
	expectStatus(t, "backoff", w, http.StatusTooManyRequests)
	if got := w.Header().Get("Retry-After"); got != "3" {
		t.Errorf("Retry-After %q, want 3", got)
	}
	f.stillWaiting(done)
	if err := f.approvals.Answer(f.approvals.Pending()[0].ID, false); err != nil {
		t.Fatal(err)
	}
	f.response(done)
}

// tapEvents collects the bus's remote:stepup events.
func tapEvents(s *RemoteService) <-chan models.RemoteStepUpEvent {
	out := make(chan models.RemoteStepUpEvent, 4)
	s.bus.Tap(func(event string, data any) {
		if ev, ok := data.(models.RemoteStepUpEvent); ok && event == EventRemoteStepUp {
			out <- ev
		}
	})
	return out
}

func expectStepUpEvent(t *testing.T, events <-chan models.RemoteStepUpEvent, want models.RemoteStepUpEvent) {
	t.Helper()
	select {
	case got := <-events:
		if got != want {
			t.Errorf("event %+v, want %+v", got, want)
		}
	case <-time.After(2 * time.Second):
		t.Fatalf("no %s event, want %+v", EventRemoteStepUp, want)
	}
}

func TestStepUpLockedAnswers403AndEmitsLocked(t *testing.T) {
	f := newListenerFixture(t)
	events := tapEvents(f.s)
	done := f.call("s1", dangerBody)
	f.waitPending(1)
	f.auth.err = ErrStepUpLocked
	w := f.stepUp("s1", stepUpBody)
	expectStatus(t, "locked", w, http.StatusForbidden)
	if !strings.Contains(w.Body.String(), ErrStepUpLocked.Error()) {
		t.Errorf("body %q lacks the lock text", w.Body.String())
	}
	expectStepUpEvent(t, events, models.RemoteStepUpEvent{Device: "phone-s1", Outcome: "locked"})
	if err := f.approvals.Answer(f.approvals.Pending()[0].ID, false); err != nil {
		t.Fatal(err)
	}
	f.response(done)
}

func TestStepUpApprovedEmitsTheMethod(t *testing.T) {
	f := newListenerFixture(t)
	events := tapEvents(f.s)
	done := f.call("s1", `{"method":"DangerWith","args":["x"]}`)
	f.waitPending(1)
	expectStatus(t, "step-up", f.stepUp("s1", stepUpBody), http.StatusNoContent)
	expectStepUpEvent(t, events, models.RemoteStepUpEvent{Device: "phone-s1", Method: "DangerWith", Outcome: "approved"})
	f.response(done)
}

func TestStepUpOtherFailuresMapToStatuses(t *testing.T) {
	cases := map[string]struct {
		err  error
		want int
	}{
		"off":     {ErrStepUpOff, http.StatusForbidden},
		"unknown": {errors.New("disk on fire"), http.StatusInternalServerError},
	}
	for name, c := range cases {
		t.Run(name, func(t *testing.T) {
			f := newListenerFixture(t)
			done := f.call("s1", dangerBody)
			f.waitPending(1)
			f.auth.err = c.err
			w := f.stepUp("s1", stepUpBody)
			expectStatus(t, name, w, c.want)
			if strings.Contains(w.Body.String(), "disk on fire") {
				t.Errorf("an internal error reached the client: %q", w.Body.String())
			}
			if err := f.approvals.Answer(f.approvals.Pending()[0].ID, false); err != nil {
				t.Fatal(err)
			}
			f.response(done)
		})
	}
}

func TestStepUpRequestShapeIsEnforced(t *testing.T) {
	f := newListenerFixture(t)
	expectStatus(t, "unknown field", f.stepUp("s1", `{"password":"p","code":"1","extra":1}`), http.StatusBadRequest)
	expectStatus(t, "not json", f.stepUp("s1", `nope`), http.StatusBadRequest)
	big := `{"password":"` + strings.Repeat("a", remoteStepUpMaxBody) + `","code":"1"}`
	expectStatus(t, "oversized", f.stepUp("s1", big), http.StatusBadRequest)

	r := httptest.NewRequest(http.MethodPost, "/api/stepup", strings.NewReader(stepUpBody))
	r.Host = testHost
	r.Header.Set("Origin", "http://"+testHost)
	r.Header.Set("Content-Type", "text/plain")
	expectStatus(t, "wrong type", do(f.h, r), http.StatusUnsupportedMediaType)
}

func TestStepUpIsAbsentWithoutACheckerOrApprovals(t *testing.T) {
	s, _ := newTestRemote(t)
	s.SetAuthorizer(stubAuthorizer{device: "phone"})
	f := &listenerFixture{t: t, h: s.Handler()}
	expectStatus(t, "no checker", f.stepUp("s1", stepUpBody), http.StatusNotFound)

	s.SetAuthorizer(&listenerStepUpAuth{stepUp: true})
	expectStatus(t, "no approvals", f.stepUp("s1", stepUpBody), http.StatusNotFound)
}

func TestStepUpRefusesAForeignOriginAndAnUnknownSession(t *testing.T) {
	f := newListenerFixture(t)
	r := httptest.NewRequest(http.MethodPost, "/api/stepup", strings.NewReader(stepUpBody))
	r.Host = testHost
	r.Header.Set("Origin", "https://evil.example")
	r.Header.Set("Content-Type", "application/json")
	expectStatus(t, "foreign origin", do(f.h, r), http.StatusForbidden)

	r = httptest.NewRequest(http.MethodPost, "/api/stepup", strings.NewReader(stepUpBody))
	r.Host = testHost
	r.Header.Set("Content-Type", "application/json")
	expectStatus(t, "no origin", do(f.h, r), http.StatusForbidden)

	f.s.SetAuthorizer(stubAuthorizer{err: errors.New("no")})
	expectStatus(t, "no session", f.stepUp("s1", stepUpBody), http.StatusUnauthorized)
	if f.auth.checkCount() != 0 {
		t.Error("a refused request reached the check")
	}
}

func TestSessionReportsWhetherStepUpIsOn(t *testing.T) {
	f := newListenerFixture(t)
	get := func() remoteSessionInfo {
		r := httptest.NewRequest(http.MethodGet, "/api/session", nil)
		r.Host = testHost
		w := do(f.h, r)
		expectStatus(t, "session", w, http.StatusOK)
		var info remoteSessionInfo
		if err := json.Unmarshal(w.Body.Bytes(), &info); err != nil {
			t.Fatal(err)
		}
		return info
	}
	if !get().StepUp {
		t.Error("stepUp false with the authenticator on")
	}
	f.auth.stepUp = false
	if get().StepUp {
		t.Error("stepUp true with the authenticator off")
	}
	f.s.SetAuthorizer(stubAuthorizer{device: "phone"})
	if get().StepUp {
		t.Error("stepUp true with no checker")
	}
}

func TestStepUpLogHoldsNeitherPasswordNorCode(t *testing.T) {
	logs := captureLog(t)
	f := newListenerFixture(t)
	done := f.call("s1", `{"method":"DangerWith","args":["arg-secret"]}`)
	f.waitPending(1)
	f.auth.err = ErrStepUpWrong
	f.stepUp("s1", `{"password":"hunter2-pw","code":"987654"}`)
	f.auth.mu.Lock()
	f.auth.err = nil
	f.auth.mu.Unlock()
	f.stepUp("s1", `{"password":"hunter2-pw","code":"987654"}`)
	f.response(done)

	all := strings.Join(logs.all(), "\n")
	for _, want := range []string{"remote: step-up", "outcome=wrong", "outcome=approved", "device=phone-s1"} {
		if !strings.Contains(all, want) {
			t.Errorf("the log lacks %q:\n%s", want, all)
		}
	}
	for _, secret := range []string{"hunter2-pw", "987654", "arg-secret"} {
		if strings.Contains(all, secret) {
			t.Errorf("%q reached the log:\n%s", secret, all)
		}
	}
}

// The wait must outlast typing a code and stay under Cloudflare's 100 s.
func TestApprovalTimeoutFitsBehindCloudflare(t *testing.T) {
	if remoteApprovalTimeout != 90*time.Second {
		t.Errorf("remoteApprovalTimeout is %s, want 90s", remoteApprovalTimeout)
	}
}
