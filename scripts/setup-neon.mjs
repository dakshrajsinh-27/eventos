#!/usr/bin/env node
/**
 * Applies neon/schema.sql to your Neon PostgreSQL database and seeds
 * initial demo accounts, 12 published ideas, 3 mentors, and 4 sample teams
 * (only if the users table is empty).
 *
 *   npm run db:setup
 *
 * Needs DATABASE_URL in .env.
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import bcrypt from "bcryptjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATABASE_URL = process.env.DATABASE_URL?.trim();
const PASSWORD = process.env.DEMO_PASSWORD?.trim() || "ChangeMe@2026";
const DOMAIN = "innovatehub.edu";

if (!DATABASE_URL) {
  console.error("Missing DATABASE_URL in .env. Copy .env.example to .env and paste your Neon connection string.");
  process.exit(1);
}

const pool = new pg.Pool({
  connectionString: DATABASE_URL,
  ssl: DATABASE_URL.includes("localhost") ? undefined : { rejectUnauthorized: false },
});

const IDEAS = [
  [1, "Campus Food-Waste Marketplace", "A mobile marketplace that lets campus canteens sell surplus meals at a discount in the last hour before closing, reducing food waste and giving students affordable meals. Includes vendor dashboards, payments and pickup scheduling.", "Combines dynamic pricing with pickup slots and waste-reduction analytics reported back to the institute's sustainability cell.", true],
  [1, "Peer Tutoring Gig Platform", "A platform where senior students offer paid or credit-based tutoring sessions to juniors, with verified grades, ratings and scheduling integrated with the academic calendar.", "Uses verified academic records for tutor credibility and a time-credit system so students can trade tutoring for other services.", false],
  [1, "Rural Artisan D2C Storefront", "A direct-to-consumer e-commerce toolkit for rural artisans around the district, with vernacular onboarding, product photography guidance and logistics integration.", "Voice-first vernacular onboarding designed for first-time smartphone users, with a shared logistics pool to cut shipping costs.", false],
  [2, "Low-Cost Air Quality Sensor Network", "Design and calibrate a network of low-cost PM2.5 and NO2 sensors across the campus and nearby areas, and study correlations with traffic and weather data over a semester.", "Field calibration against a reference monitor using machine-learning correction models, published as an open dataset.", true],
  [2, "Biodegradable Packaging from Agri Waste", "Investigate the mechanical and degradation properties of packaging films made from groundnut shells and cotton stalk waste abundant in Gujarat.", "Targets locally abundant agricultural residues and benchmarks against commercial PLA films under Indian climate conditions.", false],
  [2, "Solar Panel Dust Detection Study", "Measure efficiency loss due to dust accumulation on rooftop solar panels and evaluate cleaning schedules using image analysis and power output logs.", "Combines computer-vision dust scoring with real generation data to recommend an optimal, water-saving cleaning schedule.", false],
  [3, "AI Crop Disease Detection for Farmers", "A smartphone app that detects common diseases in cotton and groundnut leaves from photos using a lightweight CNN, and suggests treatments in Gujarati and Hindi.", "On-device inference that works offline in low-connectivity villages, trained on a locally collected leaf dataset.", true],
  [3, "Smart Attendance with Face Recognition", "A privacy-aware classroom attendance system using face recognition on an edge device, with consent management and an admin dashboard.", "Processes faces on-device and stores only embeddings, with explicit consent flows and anti-spoofing checks.", false],
  [3, "Malware Family Classifier from Sandbox Reports", "Train a model that classifies Windows malware families from dynamic sandbox behaviour reports (API calls, file and registry activity) to assist SOC analysts.", "Uses behaviour sequences rather than static signatures, making it resilient to packing and obfuscation.", false],
  [4, "Accessible Campus Navigation for the Visually Impaired", "An indoor navigation aid using BLE beacons and audio guidance to help visually impaired students move independently across campus buildings.", "Low-cost beacon layout with haptic and audio cues co-designed with visually impaired student volunteers.", true],
  [4, "Blood Donor Emergency Network", "A verified donor network that matches blood requests from nearby hospitals with eligible donors by blood group, location and last donation date.", "Real-time eligibility checks and hospital verification to prevent misuse and fake requests.", false],
  [4, "Digital Literacy Kiosk for Senior Citizens", "A touchscreen kiosk with guided lessons that teaches senior citizens to use UPI payments, government portals and video calls safely.", "Scam-awareness simulations built into every lesson, in local languages with large-type, voice-guided UI.", false],
];

async function main() {
  const schemaPath = path.resolve(__dirname, "../neon/schema.sql");
  const sql = fs.readFileSync(schemaPath, "utf8");
  console.log("• Applying neon/schema.sql to Neon PostgreSQL...");
  await pool.query(sql);

  const existing = await pool.query("SELECT count(*)::int AS c FROM public.users");
  if (existing.rows[0].c > 0) {
    console.log("• Database already contains users – schema updated, skipping demo seed.");
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const hash = await bcrypt.hash(PASSWORD, 10);

    console.log("• Creating TPO admin account...");
    const tpoRes = await client.query(
      `INSERT INTO public.users (email, password_hash, full_name, role_id, phone, activated_at)
       VALUES ($1, $2, $3, 1, '9825010000', now()) RETURNING id`,
      [`tpo@${DOMAIN}`, hash, "Training & Placement Office"],
    );
    const tpoId = tpoRes.rows[0].id;

    console.log("• Seeding 12 published ideas + 1 draft...");
    const ideaIds = {};
    for (const [catId, title, abstract, uniqueness, featured] of IDEAS) {
      const r = await client.query(
        `INSERT INTO public.project_ideas (category_id, title, abstract, uniqueness, is_featured, status, created_by)
         VALUES ($1, $2, $3, $4, $5, 'PUBLISHED', $6) RETURNING id`,
        [catId, title, abstract, uniqueness, featured, tpoId],
      );
      ideaIds[title] = r.rows[0].id;
    }
    await client.query(
      `INSERT INTO public.project_ideas (category_id, title, abstract, uniqueness, is_featured, status, created_by)
       VALUES (3, 'Draft: Exam Timetable Optimiser', 'Constraint-solver based exam timetable generator that minimises clashes for students with backlogs and elective combinations.', 'Handles backlog students explicitly.', false, 'DRAFT', $1)`,
      [tpoId],
    );

    console.log("• Seeding 3 mentors...");
    const mentorSpecs = [
      ["Dr. Kavita Mehta", `kavita.mehta@${DOMAIN}`, "EMP1001", "Computer Engineering", "Associate Professor", "9876501001", "Machine Learning, Computer Vision"],
      ["Prof. Rahul Iyer", `rahul.iyer@${DOMAIN}`, "EMP1002", "Information Technology", "Assistant Professor", "9876501002", "IoT, Embedded Systems"],
      ["Dr. Neha Trivedi", `neha.trivedi@${DOMAIN}`, "EMP1003", "Electronics & Communication", "Professor", "9876501003", "Entrepreneurship, Product Design"],
    ];
    const mentors = [];
    for (const [name, email, emp, dept, desig, phone, spec] of mentorSpecs) {
      const u = await client.query(
        `INSERT INTO public.users (email, password_hash, full_name, role_id, phone, activated_at)
         VALUES ($1, $2, $3, 3, $4, now()) RETURNING id`,
        [email, hash, name, phone],
      );
      const m = await client.query(
        `INSERT INTO public.mentor_profiles (user_id, full_name, official_email, employee_id, department, designation, contact_number, specialization, account_status, invited_at, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'ACTIVE', now(), $9) RETURNING id, user_id, full_name, official_email`,
        [u.rows[0].id, name, email, emp, dept, desig, phone, spec, tpoId],
      );
      mentors.push(m.rows[0]);
    }

    console.log("• Seeding 4 sample teams across workflow stages...");
    const stu = (name, enr, extra = {}) => ({
      full_name: name,
      email: `${name.split(" ")[0].toLowerCase()}.${name.split(" ")[1].toLowerCase()}@${DOMAIN}`,
      contact_number: `98250${enr.slice(-5)}`,
      class_name: extra.class_name || "TY-A",
      semester: extra.semester || 5,
      enrollment_number: enr,
      branch: extra.branch || "Computer Engineering",
      department: "Faculty of Engineering & Technology",
    });

    const teamSpecs = [
      {
        key: "pending",
        name: "Green Pixels",
        project: "Low-Cost Air Quality Sensor Network",
        regStatus: "PENDING",
        projStatus: "NOT_STARTED",
        leader: stu("Riya Patel", "220123107001"),
        members: [stu("Karan Joshi", "220123107002"), stu("Meera Shah", "220123107003")],
      },
      {
        key: "review",
        name: "Code Crusaders",
        project: "AI Crop Disease Detection for Farmers",
        regStatus: "APPROVED",
        projStatus: "MODIFICATIONS_REQUESTED",
        mentor: mentors[0],
        leader: stu("Aarav Shah", "220123107011"),
        members: [
          stu("Dev Mehta", "220123107012"),
          stu("Isha Rao", "220123107013"),
          stu("Nikhil Desai", "220123107014"),
          stu("Pooja Nair", "220123107015"),
        ],
      },
      {
        key: "mentor_ok",
        name: "Pathfinders",
        project: "Accessible Campus Navigation for the Visually Impaired",
        regStatus: "APPROVED",
        projStatus: "MENTOR_APPROVED",
        mentor: mentors[1],
        leader: stu("Zoya Khan", "220123107021", { branch: "Information Technology" }),
        members: [
          stu("Arjun Verma", "220123107022", { branch: "Information Technology" }),
          stu("Sneha Iyer", "220123107023", { branch: "Information Technology" }),
        ],
      },
      {
        key: "final",
        name: "Waste Warriors",
        project: "Campus Food-Waste Marketplace",
        regStatus: "APPROVED",
        projStatus: "FINAL_APPROVED",
        mentor: mentors[2],
        leader: stu("Harsh Bhatt", "220123107031", { semester: 7, class_name: "BE-B" }),
        members: [
          stu("Kriti Soni", "220123107032", { semester: 7, class_name: "BE-B" }),
          stu("Om Pandya", "220123107033", { semester: 7, class_name: "BE-B" }),
        ],
      },
    ];

    const createdTeams = {};
    for (const t of teamSpecs) {
      const lu = await client.query(
        `INSERT INTO public.users (email, password_hash, full_name, role_id, phone, activated_at)
         VALUES ($1, $2, $3, 2, $4, now()) RETURNING id`,
        [t.leader.email, hash, t.leader.full_name, t.leader.contact_number],
      );
      const leaderUserId = lu.rows[0].id;
      const tr = await client.query(
        `INSERT INTO public.teams (name, project_id, leader_user_id, registration_status, project_status, reviewed_at, final_decided_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, registration_id`,
        [
          t.name,
          ideaIds[t.project],
          leaderUserId,
          t.regStatus,
          t.projStatus,
          t.regStatus === "APPROVED" ? new Date() : null,
          t.projStatus === "FINAL_APPROVED" ? new Date() : null,
        ],
      );
      const teamId = tr.rows[0].id;
      createdTeams[t.key] = { id: teamId, regId: tr.rows[0].registration_id, leaderUserId, mentor: t.mentor };

      const all = [t.leader, ...t.members];
      for (let i = 0; i < all.length; i++) {
        const s = all[i];
        const sr = await client.query(
          `INSERT INTO public.student_profiles (user_id, full_name, email, contact_number, class_name, semester, enrollment_number, branch, department)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
          [i === 0 ? leaderUserId : null, s.full_name, s.email, s.contact_number, s.class_name, s.semester, s.enrollment_number, s.branch, s.department],
        );
        await client.query(
          `INSERT INTO public.team_members (team_id, student_id, is_leader) VALUES ($1, $2, $3)`,
          [teamId, sr.rows[0].id, i === 0],
        );
      }

      if (t.mentor) {
        await client.query(
          `INSERT INTO public.mentor_assignments (team_id, mentor_id, assigned_by, status) VALUES ($1, $2, $3, 'ACTIVE')`,
          [teamId, t.mentor.id, tpoId],
        );
      }
    }

    // Add realistic activity for review, mentor_ok, final teams
    const reviewDate = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
    await client.query(
      `INSERT INTO public.project_suggestions (team_id, mentor_id, title, details, required_improvements)
       VALUES ($1, $2, 'Expand the leaf image dataset', 'Collect at least 300 images per disease class from local farms under different lighting conditions.', 'Dataset collection plan with farm visit schedule')`,
      [createdTeams.review.id, mentors[0].id],
    );
    await client.query(
      `INSERT INTO public.review_schedules (team_id, mentor_id, review_date, review_time, review_type, description)
       VALUES ($1, $2, $3, '10:30', 'PROGRESS', 'Show model accuracy on validation set and prototype. Lab 204.')`,
      [createdTeams.review.id, mentors[0].id, reviewDate],
    );
    await client.query(
      `INSERT INTO public.project_reviews (team_id, mentor_id, decision, comments, required_improvements, improvement_status)
       VALUES ($1, $2, 'MODIFICATIONS_REQUESTED', 'Good problem framing. Add per-class precision/recall and a confusion matrix.', 'Add per-class metrics and a confusion matrix', 'PENDING')`,
      [createdTeams.review.id, mentors[0].id],
    );

    await client.query(
      `INSERT INTO public.project_reviews (team_id, mentor_id, decision, comments)
       VALUES ($1, $2, 'ACCEPTED', 'Usability results are strong (92% task completion). Recommended for final approval.')`,
      [createdTeams.mentor_ok.id, mentors[1].id],
    );
    await client.query(
      `INSERT INTO public.project_approvals (team_id, stage, decision, comments, decided_by)
       VALUES ($1, 'MENTOR', 'APPROVED', 'Usability results are strong (92% task completion).', $2)`,
      [createdTeams.mentor_ok.id, mentors[1].user_id],
    );

    await client.query(
      `INSERT INTO public.project_reviews (team_id, mentor_id, decision, comments)
       VALUES ($1, $2, 'ACCEPTED', 'Pilot with two canteens showed 38% less food waste. Excellent business model.')`,
      [createdTeams.final.id, mentors[2].id],
    );
    await client.query(
      `INSERT INTO public.project_approvals (team_id, stage, decision, comments, decided_by)
       VALUES ($1, 'MENTOR', 'APPROVED', 'Pilot showed 38% less food waste.', $2),
              ($1, 'TPO', 'APPROVED', 'Outstanding impact. Approved for the innovation showcase.', $3)`,
      [createdTeams.final.id, mentors[2].user_id, tpoId],
    );

    await client.query(
      `INSERT INTO public.notifications (user_id, title, message, type, link)
       VALUES ($1, 'New team registered', 'Team "Green Pixels" is awaiting registration approval.', 'info', $2),
              ($1, 'Project ready for final approval', 'Pathfinders was accepted by Prof. Rahul Iyer.', 'success', '/tpo/final-approvals')`,
      [tpoId, `/tpo/teams/${createdTeams.pending.id}`],
    );

    await client.query("COMMIT");
    console.log("\n✅ Neon database ready! Demo password:", PASSWORD);
    console.log("   TPO Login:    tpo@innovatehub.edu");
    console.log("   Mentor Login: kavita.mehta@innovatehub.edu");
    console.log("   Team Login:   aarav.shah@innovatehub.edu");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

main()
  .catch((e) => {
    console.error("Setup failed:", e.message);
    process.exit(1);
  })
  .finally(() => pool.end());
