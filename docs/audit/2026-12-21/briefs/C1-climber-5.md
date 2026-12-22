# Fix brief C1-climber-5

1 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## style-2 (medium, effort S)
**A fourth grey (#77767E) is under the 4.5:1 text contrast**

- File: `apps/web/src/you/sheetParts.tsx:16`
- What goes wrong: QUIET = '#77767E' is used for the 12 px axis labels of the You chart (you/ProfilePage.tsx:311), zero counts (:378) and 'Loading' in the climb sheet title (climbsheet/ClimbSheet.tsx:387). On the sheet fill rgb(30 30 35) that works out to about 3.7:1 (hand-calculated, not measured).
- Suggested fix: Use --fg-muted (about 5.4:1) in all three places and delete QUIET.
- Second reader's note: Computed: #77767E on the sheet fill rgb(30,30,35) is 3.70:1 (4.17 on the page, 2.74 on a flat glass control); --fg-muted is 5.88:1. Used at you/ProfilePage.tsx:311 (12 px axis labels) and :378 (zero counts) through QUIET (you/sheetParts.tsx:16). climbsheet/ClimbSheet.tsx:387 is a hard-coded copy (text-[#77767E]), not the QUIET constant, so deleting QUIET alone would miss it.

