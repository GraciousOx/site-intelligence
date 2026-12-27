package site_intelligence.pol_007_test

import rego.v1
import data.site_intelligence.pol_007

fixture := {
    "operation": "evaluate_lot", "day": "2026-12-22",
    "scope": {"tenant":"demo","plant":"P"},
    "part": {"tenant":"demo","plant":"P","part":"HX-42","revision":"C"},
    "lot": {"tenant":"demo","plant":"P","id":"LOT-79C","part":"HX-42","revision":"C",
            "hold":false,"cert":"QMS-8821","expires":"2027-06-30","units":1000,"arrival":0}
}

test_eligible if {
    pol_007.allow with input as fixture
    not pol_007.writeback with input as fixture
    not pol_007.egress with input as fixture
}

test_deny if {
    every patch in [{"hold":true},{"tenant":"other"},{"expires":"2026-12-10"},{"cert":""},{"revision":"B"}] {
        changed := object.union(fixture, {"lot":object.union(fixture.lot,patch)})
        not pol_007.allow with input as changed
    }
}
