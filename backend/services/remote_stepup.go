package services

import (
	"errors"
	"time"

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

var errStepUpTODO = errors.New("not implemented")

// BeginAuthenticator makes a new secret and returns it for the QR code. It is
// held in memory until ConfirmAuthenticator proves the app has it.
func (a *RemoteAuth) BeginAuthenticator(label string) (models.AuthenticatorSetup, error) {
	return models.AuthenticatorSetup{}, errStepUpTODO
}

// ConfirmAuthenticator checks one code against the pending secret, then stores
// the secret and switches step-up on.
func (a *RemoteAuth) ConfirmAuthenticator(code string) error {
	return errStepUpTODO
}

// RemoveAuthenticator deletes the secret and switches step-up off.
func (a *RemoteAuth) RemoveAuthenticator() error {
	return errStepUpTODO
}

// SetStepUp is the desktop's switch for authenticator approval.
func (a *RemoteAuth) SetStepUp(on bool) error {
	return errStepUpTODO
}

func (a *RemoteAuth) AuthenticatorState() models.AuthenticatorState {
	return models.AuthenticatorState{}
}

// CheckStepUp checks a browser session's password and code. A wait above zero
// comes with a refusal during backoff. ErrStepUpLocked is returned once, by
// the failure that switched step-up off.
func (a *RemoteAuth) CheckStepUp(session RemoteSession, password, code string) (time.Duration, error) {
	return 0, errStepUpTODO
}
