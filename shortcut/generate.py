"""Writes the unsigned Shortcut described in BUILD.md. Contains no key or server address.

Usage: python3 shortcut/generate.py OUTPUT.plist [--steps-only]
--steps-only is a smaller test build: no flights or distance, and it shows the response.
"""
import pathlib
import plistlib
import sys
import uuid

acts = []
OBJ = "\ufffc"


def add(ident, out=None, **params):
    ref = None
    if out:
        uid = str(uuid.uuid4()).upper()
        params["UUID"] = uid
        params["CustomOutputName"] = out
        ref = {"Type": "ActionOutput", "OutputUUID": uid, "OutputName": out}
    acts.append({"WFWorkflowActionIdentifier": "is.workflow.actions." + ident,
                 "WFWorkflowActionParameters": params})
    return ref


def var(name):
    return {"Type": "Variable", "VariableName": name}


def att(ref):
    return {"Value": ref, "WFSerializationType": "WFTextTokenAttachment"}


def text(*parts):
    s, ranges = "", {}
    for p in parts:
        if isinstance(p, str):
            s += p
        else:
            ranges["{%d, 1}" % len(s)] = p
            s += OBJ
    value = {"string": s}
    if ranges:
        value["attachmentsByRange"] = ranges
    return {"Value": value, "WFSerializationType": "WFTextTokenString"}


def setvar(name, ref):
    add("setvariable", WFVariableName=name, WFInput=att(ref))


def dictionary(out, items):
    rows = [{"WFItemType": kind, "WFKey": text(k), "WFValue": text(v)} for k, kind, v in items]
    return {"Value": {"WFDictionaryFieldValueItems": rows},
            "WFSerializationType": "WFDictionaryFieldValue"}


def if_(ref, condition, value=None):
    group = str(uuid.uuid4()).upper()
    extra = {} if value is None else {"WFConditionalActionString": value}
    add("conditional", GroupingIdentifier=group, WFControlFlowMode=0, WFCondition=condition,
        WFInput={"Type": "Variable", "Variable": att(ref)}, **extra)
    return group


def else_(group):
    add("conditional", GroupingIdentifier=group, WFControlFlowMode=1)


def end_if(group):
    add("conditional", GroupingIdentifier=group, WFControlFlowMode=2)


def iso(out, ref):
    return add("format.date", out, WFDate=text(ref), WFDateFormatStyle="ISO 8601",
               WFISO8601IncludeTime=True)


def detail(out, prop):
    return add("properties.health.quantity", out, WFContentItemPropertyName=prop,
               WFInput=att(var("Repeat Item")))


HAS_VALUE, NO_VALUE, IS = 100, 101, 4
STEPS_ONLY = "--steps-only" in sys.argv

# Settings. The first two Text actions are filled in by import questions.
def option(flag):
    """Value after a command-line flag, to pre-fill a personal copy. Never share such a copy."""
    return sys.argv[sys.argv.index(flag) + 1] if flag in sys.argv else ""


for name, default in (("Sync Key", option("--key")), ("Server", option("--server")),
                      ("Version", None)):
    if default is None:
        default = pathlib.Path(__file__).with_name("VERSION").read_text().strip()
    setvar(name, add("gettext", name + " Text", WFTextActionText=default))

# device_tz is informational only. The "VV" date format came out empty on iOS.
# Manual "Health" samples are not filtered here: the server drops them.
for kind, list_name in (("Steps", "Steps List"), ("Flights Climbed", "Flights List"),
                        ("Walking + Running Distance", "Distance List")):
    if STEPS_ONLY and kind != "Steps":
        continue
    samples = add("filter.health.quantity", kind + " Samples",
                  WFContentItemFilter={"Value": {
                      "WFActionParameterFilterPrefix": 1,
                      "WFContentPredicateBoundedDate": False,
                      "WFActionParameterFilterTemplates": [
                          {"Property": "Type", "Operator": 4, "Removable": False, "Bounded": True,
                           "Values": {"Enumeration": {
                               "Value": kind, "WFSerializationType": "WFStringSubstitutableState"}}},
                          # "is in the last 2 days" (unit 16 = days)
                          {"Property": "Start Date", "Operator": 1001, "Removable": True, "Bounded": True,
                           "Values": {"Number": "2", "Unit": 16}},
                      ]}, "WFSerializationType": "WFContentPredicateTableTemplate"},
                  WFContentItemSortProperty="Start Date",
                  WFContentItemSortOrder="Oldest First")
    loop = str(uuid.uuid4()).upper()
    add("repeat.each", GroupingIdentifier=loop, WFControlFlowMode=0, WFInput=att(samples))
    s = iso("S", detail("Sample Start", "Start Date"))
    e = iso("E", detail("Sample End", "End Date"))
    value = detail("Raw", "Value")
    if kind == "Walking + Running Distance":
        unit = detail("Unit", "Unit")
        miles = if_(unit, IS, "mi")
        setvar("Metres", add("math", "From Miles", WFInput=att(value), WFMathOperation="\u00d7",
                             WFMathOperand="1609.344"))
        else_(miles)
        km = if_(unit, IS, "km")
        setvar("Metres", add("math", "From Km", WFInput=att(value), WFMathOperation="\u00d7",
                             WFMathOperand="1000"))
        else_(km)
        setvar("Metres", value)
        end_if(km)
        end_if(miles)
        n = var("Metres")
    else:
        n = add("round", "N", WFInput=att(value), WFRoundTo="Ones Place", WFRoundMode="Normal")
    src = detail("Src", "Source")
    add("dictionary", "Item", WFItems=dictionary(
        "Item", [("s", 0, s), ("e", 0, e), ("n", 3, n), ("src", 0, src)]))
    results = add("repeat.each", "Repeat Results", GroupingIdentifier=loop, WFControlFlowMode=2)
    setvar(list_name, results)

setvar("Metrics", add("dictionary", "Empty"))
for key, list_name in (("steps", "Steps List"), ("flights", "Flights List"),
                       ("distance_m", "Distance List")):
    if STEPS_ONLY and key != "steps":
        continue
    group = if_(var(list_name), HAS_VALUE)
    setvar("Metrics", add("setvalueforkey", "With " + key, WFDictionary=att(var("Metrics")),
                          WFDictionaryKey=key, WFDictionaryValue=text(var(list_name))))
    end_if(group)

sent_at = iso("Sent At", add("date", "Send Time"))
header = add("dictionary", "Header", WFItems=dictionary("Header", [
    ("v", 3, "1"), ("kind", 0, "samples"), ("sent_at", 0, sent_at),
    ("device_tz", 0, "unknown"), ("shortcut_version", 0, var("Version"))]))
body = add("setvalueforkey", "Body", WFDictionary=att(header), WFDictionaryKey="metrics",
           WFDictionaryValue=text(var("Metrics")))

url = add("gettext", "Sync URL", WFTextActionText=text(var("Server"), "/functions/v1/sync"))
response = add("downloadurl", "Response", WFURL=text(url), WFHTTPMethod="POST", ShowHeaders=True,
               WFHTTPHeaders=dictionary("Headers", [
                   ("Authorization", 0, "PLACEHOLDER"), ("Content-Type", 0, "application/json")]),
               WFHTTPBodyType="File", WFRequestVariable=att(body),
               WFFormValues={"Value": {"WFDictionaryFieldValueItems": []},
                             "WFSerializationType": "WFDictionaryFieldValue"})
auth = acts[-1]["WFWorkflowActionParameters"]["WFHTTPHeaders"]
auth["Value"]["WFDictionaryFieldValueItems"][0]["WFValue"] = text("Bearer ", var("Sync Key"))

# --show-reply pops up the server's reply, for testing only.
if "--show-reply" in sys.argv:
    add("previewdocument", WFInput=att(response))

home = add("getvalueforkey", "Home Zone", WFInput=att(response), WFDictionaryKey="home_tz")
failed = if_(home, NO_VALUE)
message = add("getvalueforkey", "Error Message", WFInput=att(response), WFDictionaryKey="message")
has_message = if_(message, HAS_VALUE)
add("notification", WFNotificationActionTitle="Toe to Toe Sync",
    WFNotificationActionBody=text(message))
else_(has_message)
add("notification", WFNotificationActionTitle="Toe to Toe Sync",
    WFNotificationActionBody="Couldn't reach Toe to Toe. It will try again next time.")
end_if(has_message)
end_if(failed)

# A copy built with --server offers that address as the answer, so friends only paste their key.
questions = [{"ActionIndex": index, "Category": "Parameter", "ParameterKey": "WFTextActionText",
              "DefaultValue": default, "Text": question} for index, default, question in (
    (0, "", "Paste your sync key."),
    (2, option("--server"),
     "Server address (https://....supabase.co, no slash at the end)."))]

with open(sys.argv[1], "wb") as out:
    plistlib.dump({
        "WFWorkflowActions": acts,
        "WFWorkflowClientVersion": "2605.0.5",
        "WFWorkflowMinimumClientVersion": 900,
        "WFWorkflowMinimumClientVersionString": "900",
        "WFWorkflowIcon": {"WFWorkflowIconStartColor": 4274264319,
                           "WFWorkflowIconGlyphNumber": 59511},
        "WFWorkflowImportQuestions": questions,
        "WFWorkflowTypes": [],
        "WFWorkflowInputContentItemClasses": [],
        "WFWorkflowHasShortcutInputVariables": False,
    }, out)
