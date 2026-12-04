#!/usr/bin/env node
/**
 * Seeds realistic demonstration data through the same database functions
 * the app uses, so every workflow stage can be shown immediately.
 *
 *   npm run seed:demo
 *
 * Needs SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and VITE_SUPABASE_ANON_KEY in .env.
 * Demo accounts are created already confirmed with DEMO_PASSWORD (default ChangeMe@2026).
 * Run only on a demo / staging project.
 */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON = process.env.VITE_SUPABASE_ANON_KEY;
const PASSWORD = process.env.DEMO_PASSWORD || "ChangeMe@2026";
const DOMAIN = "demo.innovatehub.edu";

if (!URL || !SERVICE || !ANON) {
  console.error("Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / VITE_SUPABASE_ANON_KEY in .env");
  process.exit(1);
}
const admin = createClient(URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });

const must = (res, what) => {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data;
};

async function authUser(email, fullName) {
  const res = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: fullName } });
  return must(res, `create ${email}`).user.id;
}

async function signedIn(email) {
  const c = createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
  must(await c.auth.signInWithPassword({ email, password: PASSWORD }), `sign in ${email}`);
  return c;
}

const rpc = async (client, fn, args) => must(await client.rpc(fn, args), fn);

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

const student = (name, enr, extra = {}) => ({
  full_name: name,
  email: `${name.split(" ")[0].toLowerCase()}.${enr.slice(-4)}@${DOMAIN}`,
  contact_number: `98250${enr.slice(-5)}`,
  class_name: "TY-A",
  semester: 5,
  enrollment_number: enr,
  branch: "Computer Engineering",
  department: "Faculty of Engineering & Technology",
  ...extra,
});

async function main() {
  const tpoEmail = `tpo@${DOMAIN}`;
  const exists = await admin.from("users").select("id").ilike("email", tpoEmail).maybeSingle();
  if (exists.data) {
    console.log("Demo data already present – nothing to do.");
    return;
  }

  console.log("• Creating TPO account");
  const tpoId = await authUser(tpoEmail, "Training & Placement Office");
  must(await admin.from("users").insert({ id: tpoId, email: tpoEmail, full_name: "Training & Placement Office", role_id: 1, activated_at: new Date().toISOString() }), "tpo profile");
  const tpo = await signedIn(tpoEmail);

  console.log("• Creating project ideas");
  const ideas = must(await tpo.from("project_ideas").insert(IDEAS.map(([category_id, title, abstract, uniqueness, is_featured]) => ({
    category_id, title, abstract, uniqueness, is_featured, status: "PUBLISHED", created_by: tpoId,
  }))).select("id,title"), "ideas");
  must(await tpo.from("project_ideas").insert({ category_id: 3, title: "Draft: Exam Timetable Optimiser", abstract: "Constraint-solver based exam timetable generator that minimises clashes for students with backlogs and elective combinations.", uniqueness: "Handles backlog students explicitly.", status: "DRAFT", created_by: tpoId }), "draft idea");
  const idea = (t) => ideas.find((i) => i.title === t).id;

  console.log("• Creating mentors");
  const mentorRows = [
    ["Dr. Kavita Mehta", "kavita.mehta", "EMP1001", "Computer Engineering", "Associate Professor", "9876501001", "Machine Learning, Computer Vision"],
    ["Prof. Rahul Iyer", "rahul.iyer", "EMP1002", "Information Technology", "Assistant Professor", "9876501002", "IoT, Embedded Systems"],
    ["Dr. Neha Trivedi", "neha.trivedi", "EMP1003", "Electronics & Communication", "Professor", "9876501003", "Entrepreneurship, Product Design"],
  ];
  const mentors = must(await tpo.from("mentor_profiles").insert(mentorRows.map(([full_name, mail, employee_id, department, designation, contact_number, specialization]) => ({
    full_name, official_email: `${mail}@${DOMAIN}`, employee_id, department, designation, contact_number, specialization, created_by: tpoId,
  }))).select("id,official_email,full_name"), "mentors");
  // demo mentors get confirmed accounts with the demo password (real mentors receive an activation link)
  for (const m of mentors) {
    const uid = await authUser(m.official_email, m.full_name);
    await rpc(admin, "link_mentor_account", { p_mentor: m.id, p_user: uid });
    must(await admin.from("mentor_profiles").update({ account_status: "ACTIVE" }).eq("id", m.id), "activate mentor");
    must(await admin.from("users").update({ activated_at: new Date().toISOString() }).eq("id", uid), "activate user");
  }
  const [mehta, iyer, trivedi] = mentors;

  console.log("• Registering teams");
  const teams = [
    { key: "pending", team_name: "Green Pixels", project: "Low-Cost Air Quality Sensor Network", leader: student("Riya Patel", "220123107001"),
      members: [student("Karan Joshi", "220123107002"), student("Meera Shah", "220123107003")] },
    { key: "review", team_name: "Code Crusaders", project: "AI Crop Disease Detection for Farmers", leader: student("Aarav Shah", "220123107011"),
      members: [1, 2, 3, 4].map((i) => student(["Dev Mehta", "Isha Rao", "Nikhil Desai", "Pooja Nair"][i - 1], `22012310701${i + 1}`)) },
    { key: "mentor_ok", team_name: "Pathfinders", project: "Accessible Campus Navigation for the Visually Impaired", leader: student("Zoya Khan", "220123107021", { branch: "Information Technology" }),
      members: [student("Arjun Verma", "220123107022", { branch: "Information Technology" }), student("Sneha Iyer", "220123107023", { branch: "Information Technology" })] },
    { key: "final", team_name: "Waste Warriors", project: "Campus Food-Waste Marketplace", leader: student("Harsh Bhatt", "220123107031", { semester: 7, class_name: "BE-B" }),
      members: [student("Kriti Soni", "220123107032", { semester: 7, class_name: "BE-B" }), student("Om Pandya", "220123107033", { semester: 7, class_name: "BE-B" })] },
  ];
  const ids = {};
  for (const t of teams) {
    const [row] = await rpc(admin, "register_team", { p: { team_name: t.team_name, project_id: idea(t.project), leader: t.leader, members: t.members } });
    const uid = await authUser(t.leader.email, t.leader.full_name);
    await rpc(admin, "link_team_leader", { p_team: row.team_id, p_user: uid });
    must(await admin.from("users").update({ activated_at: new Date().toISOString() }).eq("id", uid), "activate leader");
    ids[t.key] = { id: row.team_id, leader: t.leader.email };
  }

  console.log("• Running workflow steps as the TPO and mentors");
  for (const k of ["review", "mentor_ok", "final"]) await rpc(tpo, "tpo_set_registration_status", { p_team: ids[k].id, p_status: "APPROVED", p_note: null });
  await rpc(tpo, "tpo_assign_mentor", { p_team: ids.review.id, p_mentor: mehta.id });
  await rpc(tpo, "tpo_assign_mentor", { p_team: ids.mentor_ok.id, p_mentor: iyer.id });
  await rpc(tpo, "tpo_assign_mentor", { p_team: ids.final.id, p_mentor: trivedi.id });

  const inDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const m1 = await signedIn(mehta.official_email);
  await rpc(m1, "mentor_add_suggestion", { p_team: ids.review.id, p_title: "Expand the leaf image dataset", p_details: "Collect at least 300 images per disease class from local farms, under different lighting conditions, before training the final model.", p_improvements: "Dataset collection plan with farm visit schedule" });
  await rpc(m1, "mentor_schedule_review", { p_team: ids.review.id, p_date: inDays(5), p_time: "10:30", p_type: "PROGRESS", p_description: "Show model accuracy on the validation set and the app prototype. Lab 204." });
  await rpc(m1, "mentor_submit_review", { p_team: ids.review.id, p_decision: "MODIFICATIONS_REQUESTED", p_comments: "Good problem framing. The evaluation section needs per-class precision/recall and a confusion matrix.", p_improvements: "Add per-class metrics and a confusion matrix", p_schedule: null });

  const m2 = await signedIn(iyer.official_email);
  await rpc(m2, "mentor_add_suggestion", { p_team: ids.mentor_ok.id, p_title: "Run a usability test", p_details: "Test the navigation prototype with at least five visually impaired volunteers and record task completion times.", p_improvements: null });
  await rpc(m2, "mentor_submit_review", { p_team: ids.mentor_ok.id, p_decision: "CONTINUE", p_comments: "Beacon placement plan is sound. Proceed to the usability test.", p_improvements: null, p_schedule: null });
  await rpc(m2, "mentor_submit_review", { p_team: ids.mentor_ok.id, p_decision: "ACCEPTED", p_comments: "Usability results are strong (92% task completion). Recommended for final approval.", p_improvements: null, p_schedule: null });

  const m3 = await signedIn(trivedi.official_email);
  await rpc(m3, "mentor_submit_review", { p_team: ids.final.id, p_decision: "ACCEPTED", p_comments: "Pilot with two canteens showed 38% less food waste. Excellent business model.", p_improvements: null, p_schedule: null });
  await rpc(tpo, "tpo_final_decision", { p_team: ids.final.id, p_decision: "APPROVED", p_comments: "Outstanding impact. Approved for the innovation showcase." });

  // demo emails are not delivered
  must(await admin.from("email_logs").update({ status: "SKIPPED", error: "demo seed" }).eq("status", "QUEUED"), "email logs");

  console.log("\n✅ Demo data ready. Sign in with password:", PASSWORD);
  console.table([
    { portal: "TPO", email: tpoEmail },
    { portal: "Mentor (reviewing)", email: mehta.official_email },
    { portal: "Mentor (accepted)", email: iyer.official_email },
    { portal: "Team – pending registration", email: ids.pending.leader },
    { portal: "Team – modifications requested", email: ids.review.leader },
    { portal: "Team – awaiting TPO approval", email: ids.mentor_ok.leader },
    { portal: "Team – final approved", email: ids.final.leader },
  ]);
}

main().catch((e) => {
  console.error("Seeding failed:", e.message);
  process.exit(1);
});
