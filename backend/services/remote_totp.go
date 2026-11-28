package services

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha1" // #nosec G505 -- RFC 6238's HMAC-SHA1; the authenticator apps ignore any other algorithm
	"crypto/subtle"
	"encoding/base32"
	"encoding/binary"
	"fmt"
	"net/url"
	"time"
)

// The authenticator's codes (#529): TOTP as RFC 6238 defines it over RFC
// 4226's HOTP. SHA1, six digits and 30-second steps are fixed: Google
// Authenticator ignores the URI's algorithm and period parameters, so any
// other choice produces codes that never match there.
const (
	totpStep        = 30
	totpDigits      = 6
	totpSecretBytes = 20 // 160 bits, RFC 4226's recommended length
	totpIssuer      = "Konnekt"
)

var totpBase32 = base32.StdEncoding.WithPadding(base32.NoPadding)

func newTOTPSecret() ([]byte, error) {
	secret := make([]byte, totpSecretBytes)
	if _, err := rand.Read(secret); err != nil {
		return nil, fmt.Errorf("authenticator secret: %w", err)
	}
	return secret, nil
}

// totpCode is HOTP(key, step) truncated to six digits (RFC 4226 § 5.3).
func totpCode(key []byte, step uint64) string {
	var msg [8]byte
	binary.BigEndian.PutUint64(msg[:], step)
	mac := hmac.New(sha1.New, key)
	mac.Write(msg[:])
	sum := mac.Sum(nil)
	off := sum[len(sum)-1] & 0x0f
	bin := binary.BigEndian.Uint32(sum[off:off+4]) & 0x7fffffff
	return fmt.Sprintf("%06d", bin%1_000_000)
}

// totpURI is the Key URI Format the QR code carries. The label names the
// computer, so two installs show apart in the app.
func totpURI(label string, secret []byte) string {
	q := url.Values{}
	q.Set("secret", totpBase32.EncodeToString(secret))
	q.Set("issuer", totpIssuer)
	return "otpauth://totp/" + url.PathEscape(totpIssuer+":"+label) + "?" + q.Encode()
}

// verifyTOTP accepts the code for the current step or one either side (clock
// drift), and refuses any step at or before last, the step a code was last
// accepted for: NIST SP 800-63B requires an OTP to be accepted only once. It
// returns the step that matched, which the caller stores as the new last.
// Every candidate is compared, so the time taken does not say which matched.
func verifyTOTP(key []byte, code string, now time.Time, last uint64) (uint64, bool) {
	if len(code) != totpDigits {
		return 0, false
	}
	t := uint64(now.Unix()) / totpStep // #nosec G115 -- the clock is after 1970
	var matched uint64
	found := false
	for _, step := range []uint64{t - 1, t, t + 1} {
		equal := subtle.ConstantTimeCompare([]byte(totpCode(key, step)), []byte(code)) == 1
		if equal && step > last && !found {
			matched, found = step, true
		}
	}
	return matched, found
}
