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
  const hash = await bcrypt.hash(PASSWORD, 10);
  if (existing.rows[0].c > 0) {
    console.log("• Database already contains Phase 1 users – ensuring Phase 2 demo seed...");
    await seedPhase2(hash);
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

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
    console.log("\n✅ Phase 1 seed ready!");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  await seedPhase2(hash);
  console.log("\n✅ Neon database ready! Demo password:", PASSWORD);
  console.log("   TPO Login:    tpo@innovatehub.edu");
  console.log("   Mentor Login: kavita.mehta@innovatehub.edu");
  console.log("   Team Login:   aarav.shah@innovatehub.edu");
  console.log("   Judge Login:  judge.ai@innovatehub.edu");
}

async function seedPhase2(hash) {
  const teamCountRes = await pool.query(`SELECT count(*)::int AS c FROM public.teams WHERE edition_year = 2027`);
  if (teamCountRes.rows[0].c >= 24) {
    console.log("• TechManjari 2027 Phase 2 demo data already present.");
    return;
  }

  console.log("• Seeding TechManjari 2027 Phase 2 demo data (24 teams, AI-1 full 10/10, 2 judges, 3 visitors)...");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const tpoRes = await client.query(`SELECT id FROM public.users WHERE role_id = 1 LIMIT 1`);
    const tpoId = tpoRes.rows[0]?.id ?? null;
    const ideasRes = await client.query(`SELECT id, category_id, title FROM public.project_ideas WHERE status = 'PUBLISHED' ORDER BY created_at ASC`);
    const ideasByCat = new Map();
    for (const row of ideasRes.rows) {
      if (!ideasByCat.has(row.category_id)) ideasByCat.set(row.category_id, []);
      ideasByCat.get(row.category_id).push(row.id);
    }
    const mentorsRes = await client.query(`SELECT id FROM public.mentor_profiles WHERE is_active = true ORDER BY created_at ASC`);
    const mentorIds = mentorsRes.rows.map((r) => r.id);

    // Ensure at least 24 teams exist in 2027
    const existingTeamsRes = await client.query(
      `SELECT t.id, t.name, pi.category_id FROM public.teams t JOIN public.project_ideas pi ON pi.id = t.project_id WHERE t.edition_year = 2027`,
    );
    const existingTeams = existingTeamsRes.rows;

    const extraSpecs = [
      [3, "Neural Ninjas", "Vikram Desai", "Computer Engineering", "AI-1", 2],
      [3, "Visionary Bots", "Ananya Kulkarni", "Computer Engineering", "AI-1", 3],
      [3, "DeepMind Builders", "Rohan Parmar", "Information Technology", "AI-1", 4],
      [3, "Tensor Titans", "Priya Jadeja", "Computer Science", "AI-1", 5],
      [3, "Prompt Pioneers", "Siddharth Joshi", "Computer Engineering", "AI-1", 6],
      [3, "EdgeAI Spark", "Kavya Trivedi", "Electronics & Communication", "AI-1", 7],
      [3, "AgriSense AI", "Manan Gohil", "Information Technology", "AI-1", 8],
      [3, "MedScan Labs", "Diya Rathod", "Computer Science", "AI-1", 9],
      [3, "VoiceBridge AI", "Yash Chauhan", "Computer Engineering", "AI-1", 10],
      [3, "Sentinels AI", "Neha Solanki", "Information Technology", "AI-2", 1],
      [3, "AutoGrade ML", "Kunal Dave", "Computer Science", "AI-2", 2],
      [1, "FinFlow Campus", "Tanvi Mehta", "Management", "ST-1", 2],
      [1, "SkillSwap Hub", "Aditya Bhatt", "Information Technology", "ST-1", 3],
      [1, "LocalKart D2C", "Nandini Vyas", "Management", "ST-1", 4],
      [4, "EduSign Connect", "Aryan Patel", "Computer Engineering", "SI-1", 2],
      [4, "CleanWater Mesh", "Shruti Pandya", "Civil Engineering", "SI-1", 3],
      [2, "NanoFilter Lab", "Devanshi Shah", "Mechanical Engineering", "RS-1", 2],
      [2, "SolarTrack Research", "Jayesh Parmar", "Electrical Engineering", "RS-1", 3],
      [1, "CampusPrint Express", "Maitri Shukla", "Information Technology", null, null],
      [4, "SafeRoute Women", "Hinal Barot", "Computer Science", null, null],
    ];

    const slotRes = await client.query(`SELECT id, code FROM public.slots WHERE edition_year = 2027`);
    const slotByCode = new Map(slotRes.rows.map((s) => [s.code, s.id]));

    // Place Phase 1 teams into initial slots if not yet placed
    const phase1Slots = {
      "Code Crusaders": ["AI-1", 1],
      "Waste Warriors": ["ST-1", 1],
      "Pathfinders": ["SI-1", 1],
      "Green Pixels": ["RS-1", 1],
    };
    for (const t of existingTeams) {
      const target = phase1Slots[t.name];
      if (target && slotByCode.get(target[0])) {
        await client.query(
          `INSERT INTO public.slot_positions (edition_year, slot_id, position_number, team_id, assigned_by)
           VALUES (2027, $1, $2, $3, $4) ON CONFLICT DO NOTHING`,
          [slotByCode.get(target[0]), target[1], t.id, tpoId],
        );
      }
    }

    let idx = 100;
    for (const [catId, teamName, leaderName, dept, slotCode, posNum] of extraSpecs) {
      idx++;
      if (existingTeams.some((t) => t.name === teamName)) continue;
      const email = `${leaderName.toLowerCase().replace(/\s+/g, ".")}@innovatehub.edu`;
      const enr = `230123107${idx}`;
      const uRes = await client.query(
        `INSERT INTO public.users (email, password_hash, full_name, role_id, phone, activated_at)
         VALUES ($1, $2, $3, 2, $4, now()) ON CONFLICT (lower(email)) DO UPDATE SET full_name = EXCLUDED.full_name RETURNING id`,
        [email, hash, leaderName, `98251${idx}01`],
      );
      const leaderUid = uRes.rows[0].id;
      const ideaPool = ideasByCat.get(catId) ?? ideasRes.rows.map((r) => r.id);
      const projectId = ideaPool[idx % ideaPool.length];
      const tr = await client.query(
        `INSERT INTO public.teams (edition_year, name, project_id, leader_user_id, registration_status, project_status, reviewed_at)
         VALUES (2027, $1, $2, $3, 'APPROVED', 'UNDER_REVIEW', now()) RETURNING id`,
        [teamName, projectId, leaderUid],
      );
      const teamId = tr.rows[0].id;
      const sr = await client.query(
        `INSERT INTO public.student_profiles (user_id, full_name, email, contact_number, class_name, semester, enrollment_number, branch, department)
         VALUES ($1, $2, $3, $4, 'TY-A', 6, $5, $6, $6) RETURNING id`,
        [leaderUid, leaderName, email, `98251${idx}01`, enr, dept],
      );
      await client.query(`INSERT INTO public.team_members (team_id, student_id, is_leader) VALUES ($1, $2, true)`, [teamId, sr.rows[0].id]);
      if (mentorIds.length > 0) {
        await client.query(
          `INSERT INTO public.mentor_assignments (team_id, mentor_id, assigned_by, status) VALUES ($1, $2, $3, 'ACTIVE')`,
          [teamId, mentorIds[idx % mentorIds.length], tpoId],
        );
      }
      if (slotCode && posNum && slotByCode.get(slotCode)) {
        await client.query(
          `INSERT INTO public.slot_positions (edition_year, slot_id, position_number, team_id, assigned_by)
           VALUES (2027, $1, $2, $3, $4) ON CONFLICT DO NOTHING`,
          [slotByCode.get(slotCode), posNum, teamId, tpoId],
        );
      }
    }

    // Seed 2 Judges if none exist in 2027
    const jCnt = await client.query(`SELECT count(*)::int AS c FROM public.judges WHERE edition_year = 2027`);
    if (jCnt.rows[0].c === 0) {
      const judgeSpecs = [
        ["Dr. Sameer Kulkarni", "judge.ai@innovatehub.edu", "9898011101", "TCS Research", "Principal AI Scientist", 3, ["AI-1", "AI-2"]],
        ["Ms. Ritu Deshmukh", "judge.startup@innovatehub.edu", "9898011102", "iCreate Gujarat", "Venture Partner", 1, ["ST-1"]],
      ];
      for (const [name, email, phone, org, desig, catId, slotCodes] of judgeSpecs) {
        const ju = await client.query(
          `INSERT INTO public.users (email, password_hash, full_name, role_id, phone, must_change_password, activated_at)
           VALUES ($1, $2, $3, 4, $4, false, now()) RETURNING id`,
          [email, hash, name, phone],
        );
        const jr = await client.query(
          `INSERT INTO public.judges (user_id, edition_year, full_name, email, phone, organization, designation, category_id, created_by)
           VALUES ($1, 2027, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
          [ju.rows[0].id, name, email, phone, org, desig, catId, tpoId],
        );
        for (const sc of slotCodes) {
          if (slotByCode.get(sc)) {
            await client.query(
              `INSERT INTO public.judge_allocations (edition_year, judge_id, allocation_type, slot_id)
               VALUES (2027, $1, 'SLOT', $2) ON CONFLICT DO NOTHING`,
              [jr.rows[0].id, slotByCode.get(sc)],
            );
          }
        }
      }
    }

    // Seed 3 Visitors if none exist in 2027
    const vCnt = await client.query(`SELECT count(*)::int AS c FROM public.visitors WHERE edition_year = 2027`);
    if (vCnt.rows[0].c === 0) {
      await client.query(
        `INSERT INTO public.visitors (edition_year, visitor_code, visitor_type, expert_subtype, full_name, organization, student_count, email, mobile)
         VALUES
           (2027, 'TM27-EXP-0001', 'EXPERT', 'TECHNICAL', 'Arvind Patel', 'eInfochips (Arrow Electronics)', NULL, 'arvind.patel@example.com', '9825099001'),
           (2027, 'TM27-EXP-0002', 'EXPERT', 'SCHOOL', 'Meenakshi Joshi', 'Shree Swaminarayan Gurukul School', 35, 'meenakshi.joshi@example.com', '9825099002'),
           (2027, 'TM27-VIS-0003', 'GENERAL', NULL, 'Kishan Dave', NULL, NULL, NULL, '9825099003')`,
      );
    }

    await client.query("COMMIT");
    console.log("• TechManjari 2027 Phase 2 seed complete.");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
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
