-- Raspunsurile parintilor din testul cu familii (fara nume, email sau date despre copil).
-- tester = primele 12 caractere hex din SHA-256(cod de tester), nu codul si nici numarul familiei.
-- device = id aleator generat in browser, ca doi parinti cu acelasi cod sa nu-si suprascrie raspunsurile.
-- night = numarul serii (1..60) pentru kind='night'; 0 pentru chestionarul final.

CREATE TABLE IF NOT EXISTS feedback (
  tester TEXT NOT NULL,
  device TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('night', 'final')),
  night INTEGER NOT NULL CHECK (night BETWEEN 0 AND 60),
  created_at TEXT NOT NULL,
  answers TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('android', 'ios', 'other')),
  in_app INTEGER NOT NULL DEFAULT 0 CHECK (in_app IN (0, 1)),
  PRIMARY KEY (tester, device, kind, night)
);
