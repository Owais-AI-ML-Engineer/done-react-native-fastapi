from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import MetaData, create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker


class Base(DeclarativeBase):
    """The tables of every feature belong to this one schema."""

    metadata = MetaData(naming_convention={
        "pk": "pk_%(table_name)s",
        "fk": "fk_%(table_name)s_%(referred_table_name)s",
        "ix": "ix_%(table_name)s_%(column_0_name)s",
        "uq": "uq_%(table_name)s_%(column_0_name)s",
        "ck": "ck_%(table_name)s_%(constraint_name)s",
    })


def make_sessions(url: str) -> sessionmaker[Session]:
    # Statements aren't kept on the connection, because a pool of the hosting service may swap it.
    return sessionmaker(create_engine(url, pool_pre_ping=True, connect_args={"prepare_threshold": None}))


def get_session(request: Request) -> Iterator[Session]:
    """One transaction for every request: all of it is saved, or nothing."""
    with request.app.state.sessions.begin() as session:
        yield session


# Saved before the answer is sent, so that the app never hears "saved" too early.
Db = Annotated[Session, Depends(get_session, scope="function")]
