package backstage

import (
	"strings"
	"testing"

	"gno.land/p/nt/uassert/v0"
)

func TestOnlyPlainLinesReachTheWall(t *testing.T) {
	uassert.True(t, plain("Glad to see the first one in the water."))
	for _, line := range []string{
		"", strings.Repeat("a", maxLine+1), "two\nlines", "**bold**", "[a](b)", "see https://example.org",
		"see WWW.example.org", "esc\x1bape", "right‮to left",
	} {
		uassert.False(t, plain(line), line)
	}
}
