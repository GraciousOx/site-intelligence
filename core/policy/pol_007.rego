package site_intelligence.pol_007

import rego.v1

# Offline policy contract for the normalized ECN fixture. Deny everything by default.
default allow := false
default writeback := false
default egress := false
default authority := "Quality engineering"

valid_day(day) if {
    is_string(day)
    regex.match("^[0-9]{4}-[0-9]{2}-[0-9]{2}$", day)
    time.parse_rfc3339_ns(sprintf("%sT00:00:00Z", [day]))
}

allow if {
    input.operation == "evaluate_lot"
    input.lot.tenant == input.scope.tenant
    input.lot.plant == input.scope.plant
    input.part.tenant == input.scope.tenant
    input.part.plant == input.scope.plant
    input.lot.part == input.part.part
    input.lot.revision == input.part.revision
    input.lot.hold == false
    trim_space(input.lot.cert) != ""
    trim_space(input.lot.id) != ""
    valid_day(input.lot.expires)
    valid_day(input.day)
    input.lot.expires >= input.day
    input.lot.units >= 0
    round(input.lot.units) == input.lot.units
    input.lot.arrival >= 0
    round(input.lot.arrival) == input.lot.arrival
}

authority := "Plant operations" if allow
