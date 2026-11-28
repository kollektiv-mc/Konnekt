package services

import (
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"time"
	"unicode/utf8"

	"konnekt/backend/models"
)

// The authenticator's half of RemoteAuth (#530, #531): enrolling it at the
// desktop, and checking a browser's password and code when it asks to approve
// its own admin call.

var (
	ErrStepUpWrong          = errors.New("wrong password or code")
	ErrStepUpOff            = errors.New("authenticator approval is off")
	ErrStepUpLocked         = errors.New("too many wrong codes: authenticator approval is off until it is switched on at the desktop")
	ErrAuthenticatorMissing = errors.New("no authenticator is set up")
	ErrAuthenticatorNoSetup = errors.New("start the authenticator setup again")
)

const (
	authenticatorFile = "authenticator.secret"
	// A QR code left on screen is not an open invitation to enrol.
	authenticatorSetupTTL = 10 * time.Minute
	// stepUpFailureLimit is the consecutive wrong answers after which the
	// desktop's say is needed again.
	stepUpFailureLimit = 10
)

// loadSecretLocked reads the enrolled key. Step-up without a key to check
// against could approve nothing or everything, so it is switched off instead.
func (a *RemoteAuth) loadSecretLocked() {
	data, err := os.ReadFile(filepath.Join(a.dir, authenticatorFile))
	if err == nil && len(data) == totpSecretBytes {
		a.secret = data
		return
	}
	switch {
	case err == nil:
		slog.Error("remote: authenticator secret has the wrong length")
	case !errors.Is(err, os.ErrNotExist):
		slog.Error("remote: read authenticator secret", "error", err)
	}
	a.state.StepUp = false
}

// BeginAuthenticator makes a new secret and returns it for the QR code. It is
// held in memory until ConfirmAuthenticator proves the app has it.
func (a *RemoteAuth) BeginAuthenticator(label string) (models.AuthenticatorSetup, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.state.Password == "" {
		return models.AuthenticatorSetup{}, errors.New("set the Remote Access password before setting up an authenticator")
	}
	secret, err := newTOTPSecret()
	if err != nil {
		return models.AuthenticatorSetup{}, err
	}
	a.setup = secret
	a.setupExpires = a.now().Add(authenticatorSetupTTL)
	return models.AuthenticatorSetup{
		URI:    totpURI(label, secret),
		Secret: totpBase32.EncodeToString(secret),
	}, nil
}

// ConfirmAuthenticator checks one code against the pending secret, then stores
// the secret and switches step-up on.
func (a *RemoteAuth) ConfirmAuthenticator(code string) error {
	defer a.flush()
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.setup == nil || !a.now().Before(a.setupExpires) {
		a.setup = nil
		return ErrAuthenticatorNoSetup
	}
	step, ok := verifyTOTP(a.setup, code, a.now(), 0)
	if !ok {
		return ErrStepUpWrong
	}
	if err := WritePrivateDataFile(a.dir, authenticatorFile, a.setup); err != nil {
		return err
	}
	previous := a.state
	a.state.StepUp, a.state.StepUpLastStep = true, step
	if err := a.saveLocked(); err != nil {
		a.state = previous
		a.removeSecretFileLocked()
		return err
	}
	a.secret, a.setup = a.setup, nil
	a.stepUpFailing = 0
	a.dirty = true
	return nil
}

// RemoveAuthenticator deletes the secret and switches step-up off.
func (a *RemoteAuth) RemoveAuthenticator() error {
	defer a.flush()
	a.mu.Lock()
	defer a.mu.Unlock()
	if err := os.Remove(filepath.Join(a.dir, authenticatorFile)); err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("remove authenticator secret: %w", err)
	}
	a.secret, a.stepUpFailing = nil, 0
	a.state.StepUp, a.state.StepUpLastStep = false, 0
	a.dirty = true
	return a.saveLocked()
}

// SetStepUp is the desktop's switch for authenticator approval.
func (a *RemoteAuth) SetStepUp(on bool) error {
	defer a.flush()
	a.mu.Lock()
	defer a.mu.Unlock()
	if on && a.secret == nil {
		return ErrAuthenticatorMissing
	}
	previous := a.state.StepUp
	a.state.StepUp = on
	if err := a.saveLocked(); err != nil {
		a.state.StepUp = previous
		return err
	}
	if on {
		a.stepUpFailing = 0
	}
	a.dirty = true
	return nil
}

func (a *RemoteAuth) AuthenticatorState() models.AuthenticatorState {
	a.mu.Lock()
	defer a.mu.Unlock()
	enrolled := a.secret != nil
	return models.AuthenticatorState{Enrolled: enrolled, StepUp: a.state.StepUp && enrolled}
}

func (a *RemoteAuth) removeSecretFileLocked() {
	if err := os.Remove(filepath.Join(a.dir, authenticatorFile)); err != nil && !errors.Is(err, os.ErrNotExist) {
		slog.Error("remote: remove authenticator secret", "error", err)
	}
}

// CheckStepUp checks a browser session's password and code. A wait above zero
// comes with a refusal during backoff. ErrStepUpLocked is returned once, by
// the failure that switched step-up off.
func (a *RemoteAuth) CheckStepUp(session RemoteSession, password, code string) (time.Duration, error) {
	defer a.flush()
	a.mu.Lock()
	if !a.state.StepUp || a.secret == nil {
		a.mu.Unlock()
		return 0, ErrStepUpOff
	}
	deviceID := ""
	for _, s := range a.sessions {
		if s.id == session.ID {
			deviceID = s.deviceID
			break
		}
	}
	if deviceID == "" {
		a.mu.Unlock()
		return 0, ErrStepUpWrong
	}
	key := "stepup:" + deviceID
	wait, admitted := a.beginLoginLocked(key)
	if !admitted {
		a.mu.Unlock()
		return wait, ErrStepUpWrong
	}
	encoded, secret, last, now := a.state.Password, a.secret, a.state.StepUpLastStep, a.now()
	a.mu.Unlock()

	// Both factors are always checked, so neither the answer nor the time it
	// takes says which was wrong.
	passwordOK := false
	if len(password) <= remotePasswordMax*utf8.UTFMax {
		a.verifyMu.Lock()
		passwordOK = verifyRemotePassword(password, encoded)
		a.verifyMu.Unlock()
	}
	step, codeOK := verifyTOTP(secret, code, now, last)
	ok := passwordOK && codeOK

	a.mu.Lock()
	defer a.mu.Unlock()
	a.endLoginLocked(key, ok)
	// The desktop may have switched step-up off while argon2 ran.
	if !a.state.StepUp || a.secret == nil {
		return 0, ErrStepUpOff
	}
	if ok {
		previous := a.state.StepUpLastStep
		a.state.StepUpLastStep = step
		if err := a.saveLocked(); err != nil {
			a.state.StepUpLastStep = previous
			return 0, err
		}
		a.stepUpFailing = 0
		return 0, nil
	}
	// shortcut: the consecutive count and the backoff are in memory, so a
	// restart resets both; revisit if step-up ever guards more than admin calls.
	a.stepUpFailing++
	if a.stepUpFailing < stepUpFailureLimit {
		return 0, ErrStepUpWrong
	}
	a.stepUpFailing = 0
	a.state.StepUp = false
	a.dirty = true
	if err := a.saveLocked(); err != nil {
		slog.Error("remote: save step-up switched off", "error", err)
	}
	return 0, ErrStepUpLocked
}
