-- Maths.csv is bind-mounted read-only at /data/Maths.csv by docker-compose.yml.
-- Header: school,sex,age,...,G3 (33 columns).
COPY maths (
    school, sex, age, address, famsize, pstatus, medu, fedu, mjob, fjob,
    reason, guardian, traveltime, studytime, failures, schoolsup, famsup,
    paid, activities, nursery, higher, internet, romantic, famrel, freetime,
    goout, dalc, walc, health, absences, g1, g2, g3
)
FROM '/data/Maths.csv'
WITH (FORMAT csv, HEADER true);
