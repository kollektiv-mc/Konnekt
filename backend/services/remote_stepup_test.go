package services

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"testing"
	"time"
)

// The authenticator against #529 to #531: enrolling at the desktop, and the
// password-plus-code check a browser's own admin call goes through.

type stepUpFixture struct {
	a       *RemoteAuth
	clock   *time.Time
	dir     string
	secret  []byte
	session RemoteSession
}

func stepOf(t time.Time) uint64 { return uint64(t.Unix()) / totpStep }

func (f *stepUpFixture) advance(steps int) {
	*f.clock = f.clock.Add(time.Duration(steps) * totpStep * time.Second)
}

// codeAt is the code for the current step plus offset.
func (f *stepUpFixture) codeAt(offset int) string {
	return totpCode(f.secret, uint64(int64(stepOf(*f.clock))+int64(offset)))
}

// beginSecret starts a setup and returns the secret it shows.
func beginSecret(t *testing.T, a *RemoteAuth) []byte {
	t.Helper()
	setup, err := a.BeginAuthenticator("test")
	if err != nil {
		t.Fatal(err)
	}
	secret, err := totpBase32.DecodeString(setup.Secret)
	if err != nil {
		t.Fatal(err)
	}
	return secret
}

// newStepUpFixture is an enrolled authenticator with step-up on and a signed-in
// session.
func newStepUpFixture(t *testing.T) *stepUpFixture {
	t.Helper()
	dir := t.TempDir()
	a, clock := newTestAuthClock(t, dir)
	if err := a.SetPassword(testPassword); err != nil {
		t.Fatal(err)
	}
	f := &stepUpFixture{a: a, clock: clock, dir: dir, secret: beginSecret(t, a)}
	if err := a.ConfirmAuthenticator(f.codeAt(0)); err != nil {
		t.Fatal(err)
	}
	_, cookie := signIn(t, a, "Phone")
	f.session = RemoteSession{ID: sessionIDOf(t, a, cookie), Device: "Phone"}
	f.advance(1)
	return f
}

func (f *stepUpFixture) check(t *testing.T, password, code string) (time.Duration, error) {
	t.Helper()
	return f.a.CheckStepUp(f.session, password, code)
}

func TestStepUpBeginNeedsAPassword(t *testing.T) {
	a := newTestAuth(t)
	if _, err := a.BeginAuthenticator("pc"); err == nil {
		t.Fatal("begin without a password should be refused")
	}
}

func TestStepUpConfirmWithoutSetup(t *testing.T) {
	a := newPasswordAuth(t)
	if err := a.ConfirmAuthenticator("123456"); !errors.Is(err, ErrAuthenticatorNoSetup) {
		t.Fatalf("err = %v, want ErrAuthenticatorNoSetup", err)
	}
}

func TestStepUpConfirmExpiresAfterTenMinutes(t *testing.T) {
	a, clock := newPasswordAuthClock(t)
	secret := beginSecret(t, a)
	*clock = clock.Add(authenticatorSetupTTL)
	err := a.ConfirmAuthenticator(totpCode(secret, stepOf(*clock)))
	if !errors.Is(err, ErrAuthenticatorNoSetup) {
		t.Fatalf("err = %v, want ErrAuthenticatorNoSetup", err)
	}
}

func TestStepUpWrongConfirmEnrolsNothing(t *testing.T) {
	a, clock := newPasswordAuthClock(t)
	secret := beginSecret(t, a)
	err := a.ConfirmAuthenticator(totpCode(secret, stepOf(*clock)-10))
	if !errors.Is(err, ErrStepUpWrong) {
		t.Fatalf("err = %v, want ErrStepUpWrong", err)
	}
	if st := a.AuthenticatorState(); st.Enrolled || st.StepUp {
		t.Errorf("state = %+v, want nothing enrolled", st)
	}
	if _, err := os.Stat(filepath.Join(a.dir, authenticatorFile)); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("secret file after a wrong code: %v", err)
	}
}

func TestStepUpConfirmStoresTheSecretApart(t *testing.T) {
	f := newStepUpFixture(t)
	if st := f.a.AuthenticatorState(); !st.Enrolled || !st.StepUp {
		t.Fatalf("state = %+v, want enrolled and on", st)
	}
	path := filepath.Join(f.dir, authenticatorFile)
	got, err := os.ReadFile(path)
	if err != nil || !bytes.Equal(got, f.secret) {
		t.Fatalf("secret file = %x, %v", got, err)
	}
	if runtime.GOOS != "windows" {
		info, err := os.Stat(path)
		if err != nil {
			t.Fatal(err)
		}
		if mode := info.Mode().Perm(); mode != 0600 {
			t.Errorf("mode = %o, want 600", mode)
		}
	}
	state, err := os.ReadFile(filepath.Join(f.dir, remoteAuthFile))
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(state, []byte(totpBase32.EncodeToString(f.secret))) {
		t.Error("remote.json holds the secret")
	}
}

func TestStepUpSurvivesReload(t *testing.T) {
	f := newStepUpFixture(t)
	b := newTestAuthIn(t, f.dir)
	if st := b.AuthenticatorState(); !st.Enrolled || !st.StepUp {
		t.Fatalf("reloaded state = %+v, want enrolled and on", st)
	}
	if b.state.StepUpLastStep == 0 {
		t.Error("the last accepted step was not kept")
	}
}

func TestStepUpOffWhenSecretFileIsGone(t *testing.T) {
	f := newStepUpFixture(t)
	if err := os.Remove(filepath.Join(f.dir, authenticatorFile)); err != nil {
		t.Fatal(err)
	}
	b := newTestAuthIn(t, f.dir)
	if st := b.AuthenticatorState(); st.Enrolled || st.StepUp {
		t.Errorf("state = %+v, want nothing enrolled", st)
	}
}

func TestStepUpRemoveDeletesTheSecret(t *testing.T) {
	f := newStepUpFixture(t)
	if err := f.a.RemoveAuthenticator(); err != nil {
		t.Fatal(err)
	}
	if st := f.a.AuthenticatorState(); st.Enrolled || st.StepUp {
		t.Errorf("state = %+v, want nothing enrolled", st)
	}
	if _, err := os.Stat(filepath.Join(f.dir, authenticatorFile)); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("secret file after remove: %v", err)
	}
	if err := f.a.RemoveAuthenticator(); err != nil {
		t.Errorf("removing twice: %v", err)
	}
}

func TestStepUpSwitchNeedsEnrolment(t *testing.T) {
	a := newPasswordAuth(t)
	if err := a.SetStepUp(true); !errors.Is(err, ErrAuthenticatorMissing) {
		t.Fatalf("err = %v, want ErrAuthenticatorMissing", err)
	}
}

func TestStepUpSwitchOffAndOn(t *testing.T) {
	f := newStepUpFixture(t)
	if err := f.a.SetStepUp(false); err != nil {
		t.Fatal(err)
	}
	if _, err := f.check(t, testPassword, f.codeAt(0)); !errors.Is(err, ErrStepUpOff) {
		t.Fatalf("err = %v, want ErrStepUpOff", err)
	}
	if err := f.a.SetStepUp(true); err != nil {
		t.Fatal(err)
	}
	if st := f.a.AuthenticatorState(); !st.Enrolled || !st.StepUp {
		t.Errorf("state = %+v, want enrolled and on", st)
	}
}

func TestStepUpCheckAcceptsPasswordAndCode(t *testing.T) {
	f := newStepUpFixture(t)
	if wait, err := f.check(t, testPassword, f.codeAt(0)); err != nil || wait != 0 {
		t.Fatalf("wait %v, err %v", wait, err)
	}
}

func TestStepUpCheckRefusesAReplayedCode(t *testing.T) {
	f := newStepUpFixture(t)
	code := f.codeAt(0)
	if _, err := f.check(t, testPassword, code); err != nil {
		t.Fatal(err)
	}
	if _, err := f.check(t, testPassword, code); !errors.Is(err, ErrStepUpWrong) {
		t.Fatalf("replay err = %v, want ErrStepUpWrong", err)
	}
}

func TestStepUpWrongFactorsGiveTheSameError(t *testing.T) {
	f := newStepUpFixture(t)
	_, errPass := f.check(t, wrongPass, f.codeAt(0))
	f.advance(1)
	_, errCode := f.check(t, testPassword, f.codeAt(-10))
	if !errors.Is(errPass, ErrStepUpWrong) || errPass.Error() != errCode.Error() {
		t.Fatalf("errors %v and %v, want the same ErrStepUpWrong", errPass, errCode)
	}
}

func TestStepUpCodeFromThreeStepsAgoIsRefused(t *testing.T) {
	f := newStepUpFixture(t)
	f.advance(4)
	if _, err := f.check(t, testPassword, f.codeAt(-3)); !errors.Is(err, ErrStepUpWrong) {
		t.Fatalf("err = %v, want ErrStepUpWrong", err)
	}
}

func TestStepUpUnknownSessionIsRefused(t *testing.T) {
	f := newStepUpFixture(t)
	_, err := f.a.CheckStepUp(RemoteSession{ID: "nope"}, testPassword, f.codeAt(0))
	if !errors.Is(err, ErrStepUpWrong) {
		t.Fatalf("err = %v, want ErrStepUpWrong", err)
	}
}

func TestStepUpBackoffAfterRepeatedFailures(t *testing.T) {
	f := newStepUpFixture(t)
	for i := 0; i < remoteLoginFree; i++ {
		if wait, err := f.check(t, wrongPass, f.codeAt(0)); wait != 0 || !errors.Is(err, ErrStepUpWrong) {
			t.Fatalf("failure %d: wait %v, err %v", i+1, wait, err)
		}
	}
	wait, err := f.check(t, testPassword, f.codeAt(0))
	if wait <= 0 || !errors.Is(err, ErrStepUpWrong) {
		t.Fatalf("during backoff: wait %v, err %v", wait, err)
	}
}

func TestStepUpTenthFailureSwitchesItOff(t *testing.T) {
	f := newStepUpFixture(t)
	for i := 1; i < stepUpFailureLimit; i++ {
		if _, err := f.check(t, wrongPass, f.codeAt(0)); !errors.Is(err, ErrStepUpWrong) {
			t.Fatalf("failure %d: %v", i, err)
		}
		*f.clock = f.clock.Add(remoteLoginCap + time.Second)
	}
	if _, err := f.check(t, wrongPass, f.codeAt(0)); !errors.Is(err, ErrStepUpLocked) {
		t.Fatalf("tenth failure err = %v, want ErrStepUpLocked", err)
	}
	if st := f.a.AuthenticatorState(); !st.Enrolled || st.StepUp {
		t.Errorf("state = %+v, want enrolled and off", st)
	}
	if _, err := f.check(t, testPassword, f.codeAt(0)); !errors.Is(err, ErrStepUpOff) {
		t.Errorf("after lockout err = %v, want ErrStepUpOff", err)
	}
	b := newTestAuthIn(t, f.dir)
	if st := b.AuthenticatorState(); st.StepUp {
		t.Error("lockout was not saved")
	}
}
