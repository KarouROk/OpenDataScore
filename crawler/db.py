import os
from pathlib import Path

import psycopg
from dotenv import load_dotenv

load_dotenv()

SCHEMA_FILE = Path(__file__).parent.parent / "sql" / "schema.sql"


def connect(**kwargs) -> psycopg.Connection:
    return psycopg.connect(
        host=os.getenv("POSTGRES_HOST", "localhost"),
        port=os.getenv("POSTGRES_PORT", "5432"),
        user=os.environ["POSTGRES_USER"],
        password=os.getenv("POSTGRES_PASSWORD"),
        dbname=os.environ["POSTGRES_DB"],
        **kwargs,
    )


def create_schema(conn: psycopg.Connection) -> None:
    conn.execute(SCHEMA_FILE.read_text())
    conn.commit()
