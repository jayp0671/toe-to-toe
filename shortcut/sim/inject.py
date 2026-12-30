"""Loads shortcuts straight into an iOS Simulator's Shortcuts database (no signing). CI only."""
import plistlib, sqlite3, sys, time, uuid

db = sqlite3.connect(sys.argv[1])
# Core Data triggers call functions plain SQLite lacks: lift them while inserting.
triggers = db.execute("select name, sql from sqlite_master where type='trigger'").fetchall()
for trigger, _ in triggers:
    db.execute(f'drop trigger "{trigger}"')


def add(name, actions):
    pk = (db.execute("select coalesce(max(Z_PK),0) from ZSHORTCUT").fetchone()[0]) + 1
    now = time.time() - 978307200
    db.execute("insert into ZSHORTCUTICON (Z_PK,Z_ENT,Z_OPT,ZBACKGROUNDCOLORVALUE,ZGLYPHNUMBER,ZWORKFLOW)"
               " values (?,11,1,4274264319,59511,?)", (pk, pk))
    db.execute("insert into ZSHORTCUTACTIONS (Z_PK,Z_ENT,Z_OPT,ZSHORTCUT,ZDATA) values (?,9,1,?,?)",
               (pk, pk, plistlib.dumps(actions, fmt=plistlib.FMT_BINARY)))
    db.execute("insert into ZSHORTCUT (Z_PK,Z_ENT,Z_OPT,ZNAME,ZWORKFLOWID,ZACTIONCOUNT,ZACTIONS,ZICON,"
               "ZHIDDENFROMLIBRARYANDSYNC,ZTOMBSTONED,ZCREATIONDATE,ZMODIFICATIONDATE,ZMINIMUMCLIENTVERSION)"
               " values (?,8,1,?,?,?,?,?,0,0,?,?,'900')",
               (pk, name, str(uuid.uuid4()).upper(), len(actions), pk, pk, now, now))
    for ent in (8, 9, 11):
        db.execute("update Z_PRIMARYKEY set Z_MAX=? where Z_ENT=?", (pk, ent))


def log(kind, amount, unit):
    return {"WFWorkflowActionIdentifier": "is.workflow.actions.health.quantity.log",
            "WFWorkflowActionParameters": {
                "WFQuantitySampleType": kind,
                "WFQuantitySampleQuantity": {"Value": {"Magnitude": amount, "Unit": unit},
                                             "WFSerializationType": "WFQuantityFieldValue"}}}


add("Seed", [log("Step Count", "1234", "count"), log("Flights Climbed", "3", "count")])
add("Sync", plistlib.load(open(sys.argv[2], "rb"))["WFWorkflowActions"])
for _, sql in triggers:
    db.execute(sql)
db.commit()
