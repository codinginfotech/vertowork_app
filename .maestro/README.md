# VertoWork app — automated UI tests (Maestro)

Install Maestro (already done on this laptop at `%USERPROFILE%\.maestro\maestro\bin\maestro.bat`),
start BlueStacks / a phone, `adb connect 127.0.0.1:5555`, start Metro, then:

```
maestro test --include-tags=smoke .maestro          # no backend needed
maestro test --include-tags=backend -e FREELANCER_EMAIL=... -e FREELANCER_PASSWORD=... -e CLIENT_EMAIL=... -e CLIENT_PASSWORD=... .maestro
```

* `smoke/` — sign-in, sign-up, forgot-password validation and navigation.
* `backend/` — need a **test** backend and two test users: a freelancer sign-up
  without an agency, and a client sign-up. They never post jobs, pay or create agencies.
* Case IDs in the test-case sheet map to these flows (column "Automation").

Unit tests (logic shared with the website): `npx jest __tests__/unit`.
