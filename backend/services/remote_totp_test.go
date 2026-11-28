package services

import (
	"testing"
	"time"
)

// RFC 4226 Appendix D's and RFC 6238 Appendix B's shared key.
var rfcTOTPKey = []byte("12345678901234567890")

func TestHOTPMatchesRFC4226(t *testing.T) {
	want := []string{"755224", "287082", "359152", "969429", "338314", "254676", "287922", "162583", "399871", "520489"}
	for i, w := range want {
		if got := totpCode(rfcTOTPKey, uint64(i)); got != w {
			t.Errorf("count %d: got %s, want %s", i, got, w)
		}
	}
}

// RFC 6238 Appendix B lists eight-digit SHA1 codes; six digits are their last six.
func TestTOTPMatchesRFC6238(t *testing.T) {
	cases := map[int64]string{59: "287082", 1111111109: "081804", 1111111111: "050471",
		1234567890: "005924", 2000000000: "279037", 20000000000: "353130"}
	for ts, want := range cases {
		if got := totpCode(rfcTOTPKey, uint64(ts)/totpStep); got != want {
			t.Errorf("T=%d: got %s, want %s", ts, got, want)
		}
	}
}

func TestVerifyTOTPWindowAndReplay(t *testing.T) {
	now := time.Unix(1234567890, 0)
	cur := uint64(now.Unix()) / totpStep
	code := totpCode(rfcTOTPKey, cur)

	step, ok := verifyTOTP(rfcTOTPKey, code, now, 0)
	if !ok || step != cur {
		t.Fatal("the current code was refused")
	}
	if _, ok := verifyTOTP(rfcTOTPKey, code, now, step); ok {
		t.Error("the same code was accepted twice")
	}
	if _, ok := verifyTOTP(rfcTOTPKey, totpCode(rfcTOTPKey, cur-1), now, step); ok {
		t.Error("an earlier step was accepted after a later one")
	}
	if _, ok := verifyTOTP(rfcTOTPKey, totpCode(rfcTOTPKey, cur-3), now, 0); ok {
		t.Error("a code from three steps ago was accepted")
	}
	if _, ok := verifyTOTP(rfcTOTPKey, totpCode(rfcTOTPKey, cur+1), now, 0); !ok {
		t.Error("the next step's code was refused")
	}
	if _, ok := verifyTOTP(rfcTOTPKey, "12345", now, 0); ok {
		t.Error("a five-digit code was accepted")
	}
}

func TestTOTPURIFormat(t *testing.T) {
	got := totpURI("Sandro PC", rfcTOTPKey)
	want := "otpauth://totp/Konnekt:Sandro%20PC?issuer=Konnekt&secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
	if got != want {
		t.Errorf("got %s, want %s", got, want)
	}
}
