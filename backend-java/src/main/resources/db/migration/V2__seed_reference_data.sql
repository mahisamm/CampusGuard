-- A ready-to-use tenant so a fresh install is usable immediately rather than
-- rejecting every registration for want of a matching email domain.
--
-- Real campuses are added by an administrator (or via CAMPUSGUARD_BOOTSTRAP_*
-- environment variables on first boot); this row exists so evaluation, demos and
-- the automated test suite always have a known-good organization to register into.

INSERT INTO organizations (name, slug, email_domain, retention_days, desk_location, desk_contact_email, active)
VALUES ('Demo University', 'demo-university', 'demo.edu', 90,
        'Student Union Building, Ground Floor, Room G12', 'lostfound@demo.edu', TRUE);

INSERT INTO zones (organization_id, building, name, is_desk, active)
SELECT o.id, z.building, z.name, z.is_desk, TRUE
FROM organizations o
CROSS JOIN (
    SELECT 'Student Union'  AS building, 'Lost & Found Desk'  AS name, TRUE  AS is_desk
    UNION ALL SELECT 'Student Union',  'Food Court',           FALSE
    UNION ALL SELECT 'Main Library',   'Ground Floor',         FALSE
    UNION ALL SELECT 'Main Library',   'Second Floor Study',   FALSE
    UNION ALL SELECT 'Main Library',   'Silent Reading Room',  FALSE
    UNION ALL SELECT 'Science Block',  'Lecture Theatre A',    FALSE
    UNION ALL SELECT 'Science Block',  'Physics Lab',          FALSE
    UNION ALL SELECT 'Sports Complex', 'Gymnasium',            FALSE
    UNION ALL SELECT 'Sports Complex', 'Changing Rooms',       FALSE
    UNION ALL SELECT 'Hostel Block A', 'Common Room',          FALSE
    UNION ALL SELECT 'Campus Grounds', 'Bus Stop',             FALSE
    UNION ALL SELECT 'Campus Grounds', 'Central Lawn',         FALSE
) z
WHERE o.slug = 'demo-university';
