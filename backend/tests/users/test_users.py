import re
from datetime import UTC, datetime, timedelta

import jwt
import pytest
from sqlalchemy import text

from app.features.users import service

ME = {"email": "a@test.com", "password": "secret123"}


def sign_up(api, **more):
    return api.post("/auth/signup", json={**ME, **more})


def code_of(emails):
    return re.search(r"\d{6}", emails[-1][1])[0]


def error(reply):
    return reply.status_code, reply.json()["code"]


@pytest.fixture
def with_email(settings):
    settings.smtp_host = "mail.test"


def test_sign_up_and_log_in(api):
    session = sign_up(api, email=" A@Test.com ").json()["session"]
    assert session["email"] == "a@test.com" and session["expires_in"] == 3600
    assert api.post("/auth/login", json=ME).status_code == 200
    assert error(sign_up(api)) == (409, "user_already_exists")
    assert error(api.post("/auth/login", json={**ME, "password": "wrong"})) == (400, "invalid_credentials")
    assert error(api.post("/auth/login", json={**ME, "email": "b@test.com"})) == (400, "invalid_credentials")


@pytest.mark.parametrize("bad", [{"password": "short"}, {"email": "nobody"}])
def test_bad_sign_up(api, bad):
    assert sign_up(api, **bad).status_code == 422


def test_nothing_secret_is_stored_readable(api, database):
    session = sign_up(api).json()["session"]
    header = {"Authorization": f"Bearer {session['access_token']}"}
    api.put("/users/me/api-keys", json={"keys": ["AIza-my-key"], "changed_at": 5}, headers=header)
    with database.begin() as db:
        saved = "".join(str(list(db.execute(text(f"select * from {t}")))) for t in ("users", "sessions", "api_keys"))
    for secret in ("secret123", session["refresh_token"], "AIza"):
        assert secret not in saved


def test_too_many_wrong_passwords(api, database):
    sign_up(api)
    wrong = {**ME, "password": "wrong"}
    for _ in range(service.MAX_FAILED):
        assert api.post("/auth/login", json=wrong).status_code == 400
    assert error(api.post("/auth/login", json=ME)) == (429, "locked")
    with database.begin() as db:
        db.execute(text("update users set locked_until = now() - interval '1 second'"))
    assert api.post("/auth/login", json=ME).status_code == 200


def test_refresh_tokens_work_once(api, database):
    first = sign_up(api).json()["session"]["refresh_token"]
    second = api.post("/auth/refresh", json={"refresh_token": first}).json()["refresh_token"]
    assert second != first
    # The answer may have been lost, so the old one works for another minute.
    third = api.post("/auth/refresh", json={"refresh_token": first}).json()["refresh_token"]
    with database.begin() as db:
        db.execute(text("update sessions set renewed_at = now() - interval '2 minutes'"))
    assert error(api.post("/auth/refresh", json={"refresh_token": first})) == (401, "session_expired")
    assert error(api.post("/auth/refresh", json={"refresh_token": second})) == (401, "session_expired")
    assert api.post("/auth/refresh", json={"refresh_token": third}).status_code == 200


def test_log_out(api):
    token = {"refresh_token": sign_up(api).json()["session"]["refresh_token"]}
    assert api.post("/auth/logout", json=token).status_code == 204
    assert error(api.post("/auth/refresh", json=token)) == (401, "session_expired")
    assert api.post("/auth/logout", json=token).status_code == 204


@pytest.mark.parametrize("secret, minutes, algorithm", [("x" * 40, 5, "HS256"), ("j" * 40, -5, "HS256"), (None, 5, "none")])
def test_forged_and_old_tokens(api, secret, minutes, algorithm):
    user_id = "00000000-0000-0000-0000-000000000001"
    token = jwt.encode({"sub": user_id, "exp": datetime.now(UTC) + timedelta(minutes=minutes)}, secret, algorithm)
    reply = api.delete("/users/me", headers={"Authorization": f"Bearer {token}"})
    assert error(reply) == (401, "token_expired")


def test_email_must_be_confirmed(api, emails, with_email):
    assert sign_up(api).json() == {"session": None}
    assert emails[0][0] == "a@test.com"
    assert error(api.post("/auth/login", json=ME)) == (400, "email_not_confirmed")
    assert error(api.post("/auth/confirm", json={**ME, "code": "x"})) == (400, "otp_expired")
    good = {**ME, "code": code_of(emails)}
    assert api.post("/auth/confirm", json=good).json()["email"] == "a@test.com"
    assert error(api.post("/auth/confirm", json=good)) == (400, "otp_expired")
    assert api.post("/auth/login", json=ME).status_code == 200


def test_a_stranger_cannot_choose_my_password(api, emails, with_email):
    sign_up(api)
    sign_up(api, password="stranger1")
    assert error(api.post("/auth/confirm", json={**ME, "code": code_of(emails)})) == (400, "otp_expired")


def test_reset_password_logs_out_other_phones(api, emails, with_email):
    sign_up(api)
    old = api.post("/auth/confirm", json={**ME, "code": code_of(emails)}).json()["refresh_token"]
    assert api.post("/auth/code", json={"email": ME["email"], "purpose": "recovery"}).status_code == 204
    new = {"email": ME["email"], "code": code_of(emails), "password": "new-secret"}
    assert api.post("/auth/reset", json=new).status_code == 200
    assert error(api.post("/auth/refresh", json={"refresh_token": old})) == (401, "session_expired")
    assert api.post("/auth/login", json={**ME, "password": "new-secret"}).status_code == 200


def test_codes_cannot_be_guessed(api, emails, with_email):
    sign_up(api)
    code = code_of(emails)
    for _ in range(5):
        api.post("/auth/confirm", json={**ME, "code": "000000" if code != "000000" else "1"})
    assert error(api.post("/auth/confirm", json={**ME, "code": code})) == (400, "otp_expired")


def test_asking_for_a_code_tells_nothing_about_the_account(api, emails, with_email):
    assert api.post("/auth/code", json={"email": "nobody@test.com", "purpose": "recovery"}).status_code == 204
    assert emails == []


def test_without_a_mail_server(api):
    assert error(api.post("/auth/code", json={"email": "a@test.com", "purpose": "recovery"})) == (400, "email_off")


def test_google_login(api, settings, monkeypatch):
    body = {"id_token": "t", "nonce": "n" * 20}
    assert error(api.post("/auth/google", json=body)) == (400, "google_off")
    settings.google_client_id = "done"
    assert error(api.post("/auth/google", json=body)) == (400, "google_failed")
    account = {"email": "A@test.com", "email_verified": True,
               "nonce": service.hashlib.sha256(b"n" * 20).hexdigest()}
    monkeypatch.setattr(service.google_tokens, "verify_oauth2_token", lambda *_: account)
    assert api.post("/auth/google", json=body).json()["email"] == "a@test.com"
    assert api.post("/auth/google", json={**body, "nonce": "m" * 20}).status_code == 400
    # An account without a password can't be opened with one.
    assert error(api.post("/auth/login", json={**ME, "password": ""})) == (400, "invalid_credentials")


def test_api_keys_keep_the_newest_change(api, user):
    mine, other = user(), user("b@test.com")
    url = "/users/me/api-keys"
    assert api.get(url, headers=mine).json() == {"saved": None}
    api.put(url, json={"keys": ["new"], "changed_at": 9}, headers=mine)
    api.put(url, json={"keys": ["old"], "changed_at": 5}, headers=mine)
    assert api.get(url, headers=mine).json() == {"saved": {"keys": ["new"], "changed_at": 9}}
    assert api.get(url, headers=other).json() == {"saved": None}


def test_a_deleted_account_leaves_nothing(api, user, database):
    mine = user()
    task = {"id": 1, "title": "t", "description": "", "category": "IMPORTANT_URGENT", "updated_at": 1,
            "remind": "2027-01-03T15:00"}
    api.post("/tasks/sync", json={"cursor": 0, "tasks": [task]}, headers=mine)
    api.put("/users/me/api-keys", json={"keys": ["k"], "changed_at": 9}, headers=mine)
    assert api.delete("/users/me", headers=mine).status_code == 204
    with database.begin() as db:
        for table in ("users", "sessions", "api_keys", "tasks", "reminders", "sync_states"):
            assert db.scalar(text(f"select count(*) from {table}")) == 0, table
    reply = api.post("/tasks/sync", json={"cursor": 0, "tasks": [task]}, headers=mine)
    assert error(reply) == (401, "session_expired")


def test_one_network_can_not_make_endless_accounts(api, settings):
    settings.vercel = True

    def make(number, address):
        # The second header is a lie that anybody can send.
        headers = {"x-vercel-forwarded-for": address, "x-forwarded-for": f"9.9.9.{number}"}
        body = {"email": f"{number}@test.com", "password": "secret123"}
        return api.post("/auth/signup", json=body, headers=headers)

    assert [make(n, f"2001:db8::{n}").status_code for n in range(10)] == [200] * 10
    assert error(make(10, "2001:db8::ffff")) == (429, "too_many")
    assert make(11, "2001:db8:0:1::1").status_code == 200
    assert api.post("/auth/login", json={"email": "1@test.com", "password": "secret123"}).status_code == 200
