package services

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

// #529 end to end: the real RemoteAuth behind the real listener and approvals.
// A signed-in browser's admin call waits, its password and a current code
// answer it, the call runs once with its own argument, and the same code does
// not approve a second call.
func TestStepUpApprovesThroughTheRealListener(t *testing.T) {
	auth := newStepUpFixture(t)
	_, cookie := signIn(t, auth.a, "Laptop")

	s, target := newTestRemote(t)
	approvals := NewRemoteApprovals()
	s.dispatcher.SetApprover(approvals.Ask)
	s.SetApprovals(approvals)
	s.SetAuthorizer(auth.a)
	h := s.Handler()

	call := func(arg string) <-chan int {
		done := make(chan int, 1)
		go func() {
			r := rpcRequest("DangerWith", `{"method":"DangerWith","args":["`+arg+`"]}`)
			r.AddCookie(cookie)
			done <- do(h, r).Code
		}()
		return done
	}
	stepUp := func(code string) int {
		r := httptest.NewRequest(http.MethodPost, "/api/stepup",
			strings.NewReader(`{"password":"`+testPassword+`","code":"`+code+`"}`))
		r.Host = testHost
		r.Header.Set("Origin", "http://"+testHost)
		r.Header.Set("Content-Type", "application/json")
		r.AddCookie(cookie)
		return do(h, r).Code
	}
	waitPending := func() {
		t.Helper()
		deadline := time.Now().Add(2 * time.Second)
		for len(approvals.Pending()) == 0 {
			if time.Now().After(deadline) {
				t.Fatal("the call never waited for approval")
			}
			time.Sleep(5 * time.Millisecond)
		}
	}

	first := call("one")
	waitPending()
	code := auth.codeAt(0)
	if got := stepUp(code); got != http.StatusNoContent {
		t.Fatalf("step-up with the right password and code: %d", got)
	}
	select {
	case got := <-first:
		if got != http.StatusOK {
			t.Fatalf("approved call answered %d", got)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("approved call still waiting")
	}
	if len(target.calls) != 1 || target.calls[0] != "DangerWith:one" {
		t.Fatalf("calls = %v, want one DangerWith with its own argument", target.calls)
	}

	second := call("two")
	waitPending()
	if got := stepUp(code); got != http.StatusForbidden {
		t.Fatalf("the same code again: %d, want 403", got)
	}
	if len(target.calls) != 1 {
		t.Fatalf("a replayed code ran the call: %v", target.calls)
	}
	pending := approvals.Pending()
	if len(pending) != 1 {
		t.Fatalf("pending = %d, want the second call still waiting", len(pending))
	}
	if err := approvals.Answer(pending[0].ID, false); err != nil {
		t.Fatal(err)
	}
	if got := <-second; got != http.StatusForbidden {
		t.Fatalf("declined call answered %d", got)
	}
}
