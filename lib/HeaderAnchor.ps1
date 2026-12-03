# The panel header's Session history + New session pair, the place patches put a
# header icon button of their own (panel-restart-button, created-files).
#
# Zero-width: a lookahead that only identifies the pair and captures names, so a
# button is inserted right before Session history without consuming or
# retyping anything. Groups, all captured, never written down:
#   1  the jsx element factory
#   2  the app's icon-button component (the one New session is drawn with)
#   3  the context (`<3>.startNewConversationTab()`)
#   4  the sessions store (`<4>.createSession()`)
#
# Up to 2.1.332 both buttons were the same component. 2.1.334 draws Session
# history with a wrapper of its own that takes one prop more before ariaLabel
# (`{ref:<r>,sessions:<s>,ariaLabel:"Session history",...}`), so that button's
# component is not captured and the icon button comes from New session.
function Find-HeaderIconGroup {
    param([string]$Text)
    $rx = '(?=([\w$]+)\([\w$]+,\{ref:[\w$]+,(?:[\w$]+:[\w$]+,){0,3}ariaLabel:"Session history",iconSize:20,.{0,160}?\}\),' +
          '\1\(([\w$]+),\{ariaLabel:"New session",iconSize:20,onClick:\(\)=>\{' +
          'if\(!([\w$]+)\.startNewConversationTab\(\)\)([\w$]+)\.createSession\(\)\})'
    # Run only around the header's own literal (lib/Anchor.ps1): a pass over the
    # whole bundle of a pattern that opens with an identifier cost 2.4 s.
    , (Find-NearLiteral $Text 'ariaLabel:"Session history",iconSize:20,' $rx -Before 200 -After 600)
}
