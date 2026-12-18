//! The local SQLite store behind the phone code's op-sqlite shim. One
//! connection per database file, so BEGIN and COMMIT sent as separate
//! statements always reach the same connection.

use rusqlite::types::{Value as SqlValue, ValueRef};
use rusqlite::{params_from_iter, Connection};
use serde::Serialize;
use serde_json::{Map, Number, Value};
use std::collections::HashMap;
use std::path::Path;
use std::sync::Mutex;

#[derive(Default)]
pub struct Databases(pub Mutex<HashMap<String, Connection>>);

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct StatementResult {
    pub rows: Vec<Map<String, Value>>,
    pub rows_affected: u64,
}

/// File names come from the webview: only `planner_<id>.db`-like names, never a path.
pub fn valid_name(name: &str) -> bool {
    name.len() <= 160
        && name.ends_with(".db")
        && !name.starts_with('.')
        && name.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '.'))
        && !name.contains("..")
}

pub fn open(dir: &Path, name: &str) -> Result<Connection, String> {
    if !valid_name(name) {
        return Err("invalid database name".into());
    }
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    Connection::open(dir.join(name)).map_err(|e| e.to_string())
}

fn to_sql(value: &Value) -> Result<SqlValue, String> {
    Ok(match value {
        Value::Null => SqlValue::Null,
        Value::Bool(b) => SqlValue::Integer(*b as i64),
        Value::Number(n) => match n.as_i64() {
            Some(i) => SqlValue::Integer(i),
            None => SqlValue::Real(n.as_f64().ok_or("bad number")?),
        },
        Value::String(s) => SqlValue::Text(s.clone()),
        _ => return Err("unsupported parameter".into()),
    })
}

fn to_json(value: ValueRef) -> Value {
    match value {
        ValueRef::Null => Value::Null,
        ValueRef::Integer(i) => Value::from(i),
        ValueRef::Real(f) => Number::from_f64(f).map(Value::Number).unwrap_or(Value::Null),
        ValueRef::Text(t) => Value::String(String::from_utf8_lossy(t).into_owned()),
        // The phone schema stores no blobs.
        ValueRef::Blob(_) => Value::Null,
    }
}

pub fn run(conn: &Connection, sql: &str, params: &[Value]) -> Result<StatementResult, String> {
    let params = params.iter().map(to_sql).collect::<Result<Vec<_>, _>>()?;
    let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
    let names: Vec<String> = stmt.column_names().iter().map(|s| s.to_string()).collect();
    if names.is_empty() {
        let changed = stmt.execute(params_from_iter(params)).map_err(|e| e.to_string())?;
        return Ok(StatementResult { rows: vec![], rows_affected: changed as u64 });
    }
    let mut rows = stmt.query(params_from_iter(params)).map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    while let Some(row) = rows.next().map_err(|e| e.to_string())? {
        let mut object = Map::new();
        for (i, name) in names.iter().enumerate() {
            object.insert(name.clone(), to_json(row.get_ref(i).map_err(|e| e.to_string())?));
        }
        out.push(object);
    }
    drop(rows);
    Ok(StatementResult { rows: out, rows_affected: conn.changes() })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn rejects_paths_and_odd_names() {
        assert!(valid_name("planner_u-1.db"));
        for bad in ["../x.db", "a/b.db", ".db", "x.txt", "..db", "a\\b.db"] {
            assert!(!valid_name(bad), "{bad}");
        }
    }

    #[test]
    fn round_trips_values_and_counts_changes() {
        let conn = Connection::open_in_memory().unwrap();
        run(&conn, "CREATE TABLE t (i INTEGER, r REAL, s TEXT, n TEXT)", &[]).unwrap();
        let ins = run(&conn, "INSERT INTO t VALUES (?, ?, ?, ?)", &[json!(7), json!(1.5), json!("ñ"), json!(null)]).unwrap();
        assert_eq!(ins.rows_affected, 1);
        let sel = run(&conn, "SELECT * FROM t WHERE i = ?", &[json!(7)]).unwrap();
        assert_eq!(sel.rows, vec![json!({"i": 7, "r": 1.5, "s": "ñ", "n": null}).as_object().unwrap().clone()]);
        let upd = run(&conn, "UPDATE t SET s = 'x'", &[]).unwrap();
        assert_eq!(upd.rows_affected, 1);
    }

    #[test]
    fn transaction_spans_separate_statements() {
        let conn = Connection::open_in_memory().unwrap();
        run(&conn, "CREATE TABLE t (i INTEGER)", &[]).unwrap();
        run(&conn, "BEGIN", &[]).unwrap();
        run(&conn, "INSERT INTO t VALUES (1)", &[]).unwrap();
        run(&conn, "ROLLBACK", &[]).unwrap();
        assert!(run(&conn, "SELECT * FROM t", &[]).unwrap().rows.is_empty());
    }
}
