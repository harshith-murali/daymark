/**
 * Development/test seed. Creates (or recreates) ONE separate demo account:
 *   demo@daymark.local  /  password: daymark-demo
 * flagged `isDemo = true`, with every activity marked `source = SEED`.
 * It never touches any other account — your real account stays empty until you log things.
 *
 * Run:  npm run db:seed        (or: npx prisma db seed)
 * Remove the demo account:  npm run db:seed -- --remove
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { parseDatabaseUrl } from "../src/lib/db-url";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client";
import { addDays, dayOfWeek, todayIn, zonedToUtc, toLocalTime } from "../src/lib/time";

const DEMO_EMAIL = "demo@daymark.local";
const DEMO_PASSWORD = "daymark-demo";
const TZ = process.env.SEED_TIMEZONE || "Asia/Kolkata";
const DAYS = Number(process.env.SEED_DAYS || 120);

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
const { pool, schema } = parseDatabaseUrl(process.env.DATABASE_URL);
const db = new PrismaClient({ adapter: new PrismaPg(pool, { schema }) });

// Deterministic PRNG so every seed run produces the same data.
let state = 20260611;
const rand = () => {
  state |= 0;
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const chance = (p: number) => rand() < p;
const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];
const between = (a: number, b: number) => Math.round(a + rand() * (b - a));
const hm = (h: number, m = 0) => `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;

async function main() {
  const existing = await db.user.findUnique({ where: { email: DEMO_EMAIL } });
  if (existing && !existing.isDemo) throw new Error(`${DEMO_EMAIL} exists but is not a demo account — refusing to touch it.`);
  if (existing) await db.user.delete({ where: { id: existing.id } }); // cascades to all demo records
  if (process.argv.includes("--remove")) {
    console.log("Demo account removed.");
    return;
  }

  const now = new Date();
  const today = todayIn(TZ, now);
  const nowTime = toLocalTime(now, TZ);
  const start = addDays(today, -DAYS);
  const user = await db.user.create({
    data: { email: DEMO_EMAIL, name: "Demo User", passwordHash: await bcrypt.hash(DEMO_PASSWORD, 12), timezone: TZ, isDemo: true, createdAt: zonedToUtc(start, "08:00", TZ), settings: { create: { theme: "dark", weekStartsOn: 1 } } },
  });
  const uid = user.id;

  /** Creates an activity (only if its time has already passed) and returns its id. */
  const act = async (a: { type: Prisma.ActivityCreateInput["type"]; title: string; date: string; time: string; durationMin?: number | null; subjectId?: string; projectId?: string; categoryId?: string; description?: string; value?: number; unit?: string; fields?: Prisma.InputJsonValue }) => {
    if (a.date > today || (a.date === today && a.time > nowTime)) return null;
    const r = await db.activity.create({
      data: { userId: uid, type: a.type, title: a.title, localDate: a.date, occurredAt: zonedToUtc(a.date, a.time, TZ), durationMin: a.durationMin ?? null, subjectId: a.subjectId, projectId: a.projectId, categoryId: a.categoryId, description: a.description, value: a.value, unit: a.unit, fields: a.fields, source: "SEED" },
    });
    return r.id;
  };

  // ── Settings: goals & categories (same starter set as a new account) ──
  const goals: [Prisma.GoalCreateManyInput["metric"], string, number, Partial<Prisma.GoalCreateManyInput>][] = [
    ["PROTEIN", "Protein", 100, { weight: 2 }],
    ["CALORIES", "Calories", 2200, { mode: "NEAR" }],
    ["WORKOUT", "Workout", 1, { daysOfWeek: [1, 2, 4, 5, 6], weight: 2 }],
    ["DSA_PROBLEMS", "DSA problems", 3, { weight: 2 }],
    ["LEETCODE_PROBLEMS", "LeetCode", 1, {}],
    ["CODEFORCES_PROBLEMS", "Codeforces problems", 5, { period: "WEEKLY" }],
    ["STUDY_MINUTES", "Study", 90, { daysOfWeek: [1, 2, 3, 4, 5], weight: 2 }],
    ["PROJECT_MINUTES", "Projects", 60, {}],
    ["JOURNAL", "Journal", 1, {}],
    ["HABITS", "Habits", 100, {}],
  ];
  await db.goal.createMany({ data: goals.map(([metric, label, target, rest], i) => ({ userId: uid, metric, label, target, daysOfWeek: [], sortOrder: i, ...rest })) });
  const reading = await db.category.create({ data: { userId: uid, name: "Reading", slug: "reading", icon: "book-open", color: "#f59e0b", fields: [{ key: "book", label: "Book", type: "text" }, { key: "pages", label: "Pages", type: "number", unit: "pages" }] } });
  const learning = await db.category.create({ data: { userId: uid, name: "Learning", slug: "learning", icon: "lightbulb", color: "#a78bfa", fields: [{ key: "topic", label: "Topic", type: "text" }, { key: "source", label: "Source", type: "select", options: ["Course", "Video", "Article", "Docs", "Book"] }] } });
  await db.category.create({ data: { userId: uid, name: "Personal", slug: "personal", icon: "heart", color: "#fb7185", productive: false, fields: [] } });

  // ── Reference data ──
  const foods = await Promise.all(
    [
      ["Oats with milk", 1, "bowl", 320, 14, 48, 8],
      ["Boiled eggs", 2, "eggs", 156, 13, 1, 11],
      ["Chicken breast", 150, "g", 248, 46, 0, 5],
      ["Rice", 1, "cup", 205, 4, 45, 0.4],
      ["Dal", 1, "bowl", 180, 12, 28, 3],
      ["Roti", 2, "pcs", 240, 8, 46, 4],
      ["Paneer bhurji", 1, "plate", 360, 22, 8, 26],
      ["Whey protein", 1, "scoop", 120, 24, 3, 1.5],
      ["Banana", 1, "medium", 105, 1.3, 27, 0.4],
      ["Greek yogurt", 200, "g", 146, 20, 8, 4],
      ["Peanut butter toast", 2, "slices", 380, 14, 36, 20],
      ["Mixed salad", 1, "bowl", 90, 3, 12, 4],
    ].map(([name, servingSize, servingUnit, calories, protein, carbs, fat], i) =>
      db.foodItem.create({ data: { userId: uid, name: name as string, servingSize: servingSize as number, servingUnit: servingUnit as string, calories: calories as number, protein: protein as number, carbs: carbs as number, fat: fat as number, favorite: i < 4 } }),
    ),
  );
  const food = (n: string) => foods.find((f) => f.name === n)!;
  const exerciseNames = [["Bench press", "Chest"], ["Squat", "Legs"], ["Deadlift", "Back"], ["Overhead press", "Shoulders"], ["Barbell row", "Back"], ["Pull-up", "Back"], ["Bicep curl", "Arms"], ["Lunges", "Legs"]] as const;
  const exercises = Object.fromEntries(await Promise.all(exerciseNames.map(async ([name, muscleGroup]) => [name, await db.exercise.create({ data: { userId: uid, name, muscleGroup } })])));
  const sem = await db.semester.create({ data: { userId: uid, name: "Semester 5", startDate: addDays(today, -DAYS - 10), endDate: addDays(today, 45), isCurrent: true, attendanceTarget: 75 } });
  await db.semester.create({ data: { userId: uid, name: "Semester 4", startDate: addDays(today, -DAYS - 200), endDate: addDays(today, -DAYS - 20), isCurrent: false } });
  const subjects = await Promise.all(
    [
      ["Operating Systems", "CS301", "#2dd4bf", [1, 3, 5]],
      ["Computer Networks", "CS302", "#38bdf8", [1, 2, 4]],
      ["Database Systems", "CS303", "#a78bfa", [2, 4, 5]],
      ["Theory of Computation", "CS304", "#f472b6", [1, 3]],
      ["Software Engineering", "CS305", "#fbbf24", [2, 5]],
    ].map(async ([name, code, color, days]) => ({ days: days as number[], s: await db.subject.create({ data: { userId: uid, semesterId: sem.id, name: name as string, code: code as string, credits: 4, color: color as string } }) })),
  );
  const projects = await Promise.all([
    db.project.create({ data: { userId: uid, name: "Daymark", description: "Personal life OS — Next.js, Prisma, local LLMs.", color: "#f472b6", techStack: ["Next.js", "Prisma", "MySQL", "Ollama"] } }),
    db.project.create({ data: { userId: uid, name: "Compiler in Rust", description: "Toy language with a bytecode VM.", color: "#fb923c", techStack: ["Rust"] } }),
    db.project.create({ data: { userId: uid, name: "Portfolio site", status: "COMPLETED", color: "#38bdf8", techStack: ["Astro"] } }),
  ]);
  const habitRead = await db.habit.create({ data: { userId: uid, name: "Read 20 pages", icon: "book-open", color: "#f59e0b", daysOfWeek: [], target: 20, unit: "pages", createdAt: zonedToUtc(start, "08:00", TZ), sortOrder: 0 } });
  const habitMed = await db.habit.create({ data: { userId: uid, name: "Meditate", icon: "brain", color: "#a78bfa", daysOfWeek: [], target: 1, createdAt: zonedToUtc(start, "08:00", TZ), sortOrder: 1 } });
  await db.habit.create({ data: { userId: uid, name: "Gym 4× a week", icon: "dumbbell", color: "#fb923c", frequency: "WEEKLY", weeklyTarget: 4, daysOfWeek: [], target: 1, tracking: "AUTO", autoMetric: "WORKOUT", createdAt: zonedToUtc(start, "08:00", TZ), sortOrder: 2 } });
  await db.habit.create({ data: { userId: uid, name: "Solve 2 DSA problems", icon: "binary", color: "#818cf8", daysOfWeek: [], target: 2, tracking: "AUTO", autoMetric: "DSA_PROBLEMS", createdAt: zonedToUtc(start, "08:00", TZ), sortOrder: 3 } });
  await db.platformProfile.create({ data: { userId: uid, platform: "LEETCODE", handle: "demo_coder", baselineEasy: 84, baselineMedium: 61, baselineHard: 9, globalRanking: 412000 } });
  await db.platformProfile.create({ data: { userId: uid, platform: "CODEFORCES", handle: "demo_cf", baselineSolved: 140 } });

  const PROBLEMS: [string, string, "EASY" | "MEDIUM" | "HARD", string[]][] = [
    ["Two Sum", "1", "EASY", ["Arrays", "Hashing"]], ["Longest Substring Without Repeating Characters", "3", "MEDIUM", ["Strings", "Sliding Window"]], ["Median of Two Sorted Arrays", "4", "HARD", ["Binary Search", "Arrays"]],
    ["Container With Most Water", "11", "MEDIUM", ["Two Pointers", "Arrays"]], ["3Sum", "15", "MEDIUM", ["Two Pointers", "Sorting"]], ["Valid Parentheses", "20", "EASY", ["Stacks", "Strings"]], ["Merge k Sorted Lists", "23", "HARD", ["Heaps", "Linked Lists"]],
    ["Search in Rotated Sorted Array", "33", "MEDIUM", ["Binary Search"]], ["Combination Sum", "39", "MEDIUM", ["Backtracking"]], ["Trapping Rain Water", "42", "HARD", ["Two Pointers", "Stacks"]], ["Permutations", "46", "MEDIUM", ["Backtracking", "Recursion"]],
    ["Maximum Subarray", "53", "MEDIUM", ["Dynamic Programming", "Arrays"]], ["Merge Intervals", "56", "MEDIUM", ["Sorting", "Arrays"]], ["Climbing Stairs", "70", "EASY", ["Dynamic Programming"]], ["Edit Distance", "72", "MEDIUM", ["Dynamic Programming", "Strings"]],
    ["Minimum Window Substring", "76", "HARD", ["Sliding Window", "Hashing"]], ["Subsets", "78", "MEDIUM", ["Backtracking", "Bit Manipulation"]], ["Largest Rectangle in Histogram", "84", "HARD", ["Stacks"]], ["Validate BST", "98", "MEDIUM", ["BST", "Trees"]],
    ["Level Order Traversal", "102", "MEDIUM", ["Trees", "Queues"]], ["Max Depth of Binary Tree", "104", "EASY", ["Trees", "Recursion"]], ["Best Time to Buy and Sell Stock", "121", "EASY", ["Arrays", "Greedy"]], ["Word Ladder", "127", "HARD", ["Graphs"]],
    ["Clone Graph", "133", "MEDIUM", ["Graphs"]], ["LRU Cache", "146", "MEDIUM", ["Hashing", "Linked Lists"]], ["Min Stack", "155", "MEDIUM", ["Stacks"]], ["Number of Islands", "200", "MEDIUM", ["Graphs"]],
    ["Course Schedule", "207", "MEDIUM", ["Graphs"]], ["Implement Trie", "208", "MEDIUM", ["Tries"]], ["Kth Largest Element", "215", "MEDIUM", ["Heaps", "Sorting"]], ["Coin Change", "322", "MEDIUM", ["Dynamic Programming"]],
    ["Longest Increasing Subsequence", "300", "MEDIUM", ["Dynamic Programming", "Binary Search"]], ["Top K Frequent Elements", "347", "MEDIUM", ["Heaps", "Hashing"]], ["Redundant Connection", "684", "MEDIUM", ["Disjoint Set Union", "Graphs"]],
    ["Network Delay Time", "743", "MEDIUM", ["Graphs"]], ["Koko Eating Bananas", "875", "MEDIUM", ["Binary Search"]], ["Range Sum Query - Mutable", "307", "MEDIUM", ["Segment Trees"]], ["Counting Bits", "338", "EASY", ["Bit Manipulation", "Dynamic Programming"]],
  ];
  const CF_TOPICS = [["Greedy", "Math"], ["Implementation"], ["Constructive"], ["Binary Search", "Sorting"], ["Number Theory", "Math"], ["Dynamic Programming"], ["Graphs"], ["Prefix Sums"], ["Two Pointers"], ["Combinatorics", "Math"]];
  const GFG = ["Detect cycle in undirected graph", "Kadane's algorithm", "Rat in a maze", "Topological sort", "Minimum spanning tree", "Count inversions", "N-Queens", "Bellman-Ford"];
  let lcIdx = 0;
  let cfNo = 1900;
  let cfRating = 1120;
  let lcRating = 1520;
  const revisable: { id: string; date: string }[] = [];

  const JOURNAL = [
    ["Productive morning", "Got through the OS lecture notes before class. **Paging finally clicked** — the TLB walk-through helped.", "learned", ["os", "college"]],
    ["Struggled with DP", "Spent an hour on edit distance. Got the recurrence but kept messing up base cases. Revisit tomorrow.", "struggle", ["dsa"]],
    ["Gym + deep work", "Heavy squat day, then 2 focused hours on the compiler's parser. Feeling good.", "did", ["gym", "projects"]],
    ["Contest reflection", "Solved A–C quickly, stuck on D (constructive). Need more practice with these.", "thought", ["codeforces"]],
    ["Low energy day", "Slept badly. Kept it light: revision + a walk. That's fine.", "general", ["health"]],
    ["Shipped a feature", "Finished the timeline view in Daymark. Small win, but it looks great.", "accomplished", ["projects"]],
    ["Networks lab", "Wireshark lab on TCP handshakes — fun to see SYN/ACK in real traffic.", "learned", ["college", "networks"]],
    ["Planning the week", "- 15 DSA problems\n- Finish DBMS assignment\n- 4 gym sessions\n- Read 100 pages", "priority", ["planning"]],
  ] as const;
  const MEAL_PLAN: [string, string, number, string[]][] = [
    ["BREAKFAST", "08:15", 0.9, ["Oats with milk", "Boiled eggs", "Banana"]],
    ["LUNCH", "13:10", 0.95, ["Rice", "Dal", "Chicken breast", "Mixed salad", "Roti"]],
    ["SNACK", "17:00", 0.6, ["Whey protein", "Greek yogurt", "Peanut butter toast", "Banana"]],
    ["DINNER", "20:30", 0.9, ["Roti", "Paneer bhurji", "Dal", "Chicken breast", "Rice"]],
  ];

  for (let i = DAYS; i >= 0; i--) {
    const date = addDays(today, -i);
    const dow = dayOfWeek(date);
    const weekday = dow >= 1 && dow <= 5;
    const motivated = chance(0.82); // some days are just slower
    const phase = (DAYS - i) / DAYS; // 0 → 1, gentle improvement over time

    // Nutrition
    if (chance(0.88)) {
      for (const [meal, time, p, options] of MEAL_PLAN) {
        if (!chance(p)) continue;
        const items = [pick(options), ...(chance(0.6) ? [pick(options)] : [])].filter((v, k, a) => a.indexOf(v) === k);
        for (const name of items) {
          const f = food(name);
          const q = chance(0.25) ? 1.5 : 1;
          const id = await act({ type: "MEAL", title: `${name}`, date, time });
          if (!id) continue;
          await db.nutritionLog.create({ data: { userId: uid, activityId: id, foodItemId: f.id, name, quantity: f.servingSize * q, unit: f.servingUnit, calories: Math.round(f.calories * q), protein: +(f.protein * q).toFixed(1), carbs: +(f.carbs * q).toFixed(1), fat: +(f.fat * q).toFixed(1), mealType: meal as "BREAKFAST" } });
        }
      }
    }

    // Workouts: scheduled Mon/Tue/Thu/Fri/Sat, ~80% adherence; occasional run on rest days.
    const trainingDay = [1, 2, 4, 5, 6].includes(dow);
    if ((trainingDay && chance(0.8)) || (!trainingDay && chance(0.15))) {
      const strength = trainingDay && chance(0.85);
      if (strength) {
        const split = [["Bench press", "Overhead press", "Bicep curl"], ["Squat", "Lunges"], ["Deadlift", "Barbell row", "Pull-up"]][(DAYS - i) % 3];
        const id = await act({ type: "WORKOUT", title: `${split[0]} day`, date, time: hm(18, between(0, 40)), durationMin: between(50, 80) });
        if (id) {
          const w = await db.workout.create({ data: { userId: uid, activityId: id, kind: "STRENGTH" } });
          let idx = 0;
          for (const ex of split) {
            const base = { "Bench press": 50, "Overhead press": 32, "Bicep curl": 12, Squat: 70, Lunges: 20, Deadlift: 90, "Barbell row": 45, "Pull-up": 0 }[ex] ?? 20;
            const weight = base ? Math.round((base + base * 0.2 * phase) / 2.5) * 2.5 : 0;
            for (let s = 0; s < 3; s++) await db.workoutSet.create({ data: { workoutId: w.id, exerciseId: exercises[ex].id, setIndex: idx++, reps: ex === "Pull-up" ? between(6, 10) : between(5, 10), weightKg: weight || null, restSec: 90 } });
          }
        }
      } else {
        const km = +(3 + rand() * 4).toFixed(1);
        const id = await act({ type: "WORKOUT", title: `${km} km run`, date, time: hm(6, between(15, 50)), durationMin: Math.round(km * 6.2) });
        if (id) await db.workout.create({ data: { userId: uid, activityId: id, kind: "RUN", distanceKm: km, caloriesBurned: Math.round(km * 65) } });
      }
    }

    // College: attendance on scheduled days (weekdays only), study sessions.
    if (weekday) {
      for (const { s, days } of subjects) {
        if (!days.includes(dow)) continue;
        const cancelled = chance(0.04);
        const present = !cancelled && chance(s.name === "Theory of Computation" ? 0.68 : 0.88);
        const status = cancelled ? "CANCELLED" : present ? "PRESENT" : "ABSENT";
        const time = hm(9 + subjects.findIndex((x) => x.s.id === s.id));
        if (date > today || (date === today && time > nowTime)) continue;
        const activityId = status === "PRESENT" ? await act({ type: "LECTURE", title: `Lecture attended: ${s.name}`, date, time, durationMin: 60, subjectId: s.id }) : null;
        await db.attendanceRecord.create({ data: { userId: uid, subjectId: s.id, date, kind: "LECTURE", status, activityId } });
      }
      if (chance(0.7 * (motivated ? 1 : 0.5))) {
        const s = pick(subjects).s;
        await act({ type: "STUDY", title: `Studied ${s.name}`, date, time: hm(16, between(0, 30)), durationMin: between(40, 120), subjectId: s.id, description: chance(0.4) ? "Went through lecture notes and solved previous-year questions." : undefined });
      }
    }

    // DSA problems
    const nProblems = motivated ? between(phase > 0.5 ? 1 : 0, phase > 0.6 ? 5 : 4) : chance(0.3) ? 1 : 0;
    for (let k = 0; k < nProblems; k++) {
      const r = rand();
      const time = hm(21 + Math.floor(k / 2), (k * 23) % 60);
      if (r < 0.6) {
        const [name, num, diff, topics] = PROBLEMS[lcIdx++ % PROBLEMS.length];
        const repeat = lcIdx > PROBLEMS.length;
        const title = repeat ? `${name} (variant ${Math.ceil(lcIdx / PROBLEMS.length)})` : name;
        const minutes = diff === "EASY" ? between(8, 20) : diff === "MEDIUM" ? between(20, 50) : between(45, 90);
        const solved = chance(diff === "HARD" ? 0.7 : 0.92);
        const id = await act({ type: "PROBLEM", title: `${solved ? "Solved" : "Attempted"}: ${title}`, date, time, durationMin: minutes });
        if (!id) continue;
        const schedule = diff !== "EASY" && chance(0.35);
        const p = await db.problem.create({
          data: { userId: uid, activityId: id, platform: "LEETCODE", name: title, externalId: repeat ? null : num, url: `https://leetcode.com/problems/${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}/`, topics, difficulty: diff, status: solved ? "SOLVED" : "ATTEMPTED", timeTakenMin: minutes, approach: chance(0.5) ? `Used ${topics[0].toLowerCase()} approach; O(n) pass with careful edge cases.` : null, timeComplexity: chance(0.6) ? pick(["O(n)", "O(n log n)", "O(n²)", "O(log n)"]) : null, revisionStatus: schedule ? "SCHEDULED" : "NONE", nextRevisionDate: schedule ? addDays(date, 1) : null },
        });
        if (schedule) revisable.push({ id: p.id, date });
      } else if (r < 0.85) {
        const letter = pick(["A", "B", "B", "C", "C", "D"]);
        const rating = { A: 800, B: 1100, C: 1400, D: 1700 }[letter]! + between(0, 2) * 100;
        const code = `${cfNo}${letter}`;
        cfNo += chance(0.5) ? 1 : 0;
        const minutes = between(15, 70);
        const id = await act({ type: "PROBLEM", title: `Solved: CF ${code}`, date, time, durationMin: minutes });
        if (id) await db.problem.create({ data: { userId: uid, activityId: id, platform: "CODEFORCES", name: `Problem ${code}`, externalId: null, problemIndex: letter, url: `https://codeforces.com/problemset/problem/${cfNo}/${letter}`, topics: pick(CF_TOPICS), rating, status: "SOLVED", timeTakenMin: minutes } });
      } else {
        const name = pick(GFG);
        const id = await act({ type: "PROBLEM", title: `Solved: ${name}`, date, time, durationMin: between(15, 40) });
        if (id) await db.problem.create({ data: { userId: uid, activityId: id, platform: "GFG", name: `${name} #${between(1, 999)}`, topics: ["Graphs"], difficulty: "MEDIUM", status: "SOLVED" } });
      }
    }

    // Contests: Codeforces roughly every 9 days, LeetCode weekly on Sundays.
    if ((DAYS - i) % 9 === 4) {
      const old = cfRating;
      cfRating = Math.max(900, cfRating + between(-35, 70));
      const id = await act({ type: "CONTEST", title: `Codeforces Round #${880 + (DAYS - i)} (Div. 2)`, date, time: "20:05", durationMin: 120 });
      if (id) await db.contest.create({ data: { userId: uid, activityId: id, platform: "CODEFORCES", name: `Codeforces Round #${880 + (DAYS - i)} (Div. 2)`, rank: between(2500, 9000), totalParticipants: 21000, solved: between(2, 4), totalProblems: 6, oldRating: old, newRating: cfRating } });
    }
    if (dow === 0 && chance(0.75)) {
      const old = lcRating;
      lcRating = Math.max(1400, lcRating + between(-25, 45));
      const id = await act({ type: "CONTEST", title: `LeetCode Weekly Contest ${380 + Math.floor((DAYS - i) / 7)}`, date, time: "08:00", durationMin: 90 });
      if (id) await db.contest.create({ data: { userId: uid, activityId: id, platform: "LEETCODE", name: `Weekly Contest ${380 + Math.floor((DAYS - i) / 7)}`, rank: between(3000, 15000), totalParticipants: 28000, solved: between(2, 4), totalProblems: 4, oldRating: old, newRating: lcRating } });
    }

    // Projects
    if (motivated && chance(0.6)) {
      const pr = chance(0.65) ? projects[0] : projects[1];
      await act({ type: "PROJECT", title: pick(["Implemented API routes", "Refactored data layer", "Fixed bugs", "Wrote tests", "Designed UI", "Parser work", "Bytecode VM opcodes"]), date, time: hm(22, 10), durationMin: between(30, 120), projectId: pr.id });
    }

    // Habits (manual) + reading custom activity
    if (chance(motivated ? 0.8 : 0.4)) {
      const pages = between(15, 40);
      const id = await act({ type: "HABIT", title: `Read 20 pages: ${pages} pages`, date, time: "23:00", value: pages, unit: "pages" });
      if (id) await db.habitCompletion.create({ data: { habitId: habitRead.id, userId: uid, date, value: pages, activityId: id } });
      if (chance(0.5)) await act({ type: "CUSTOM", title: "Reading", date, time: "23:05", durationMin: between(20, 45), categoryId: reading.id, fields: { book: pick(["Designing Data-Intensive Applications", "Atomic Habits", "The Pragmatic Programmer"]), pages } });
    }
    if (chance(0.65)) {
      const id = await act({ type: "HABIT", title: "Meditate", date, time: "07:10", value: 1 });
      if (id) await db.habitCompletion.create({ data: { habitId: habitMed.id, userId: uid, date, value: 1, activityId: id } });
    }
    if (chance(0.12)) await act({ type: "CUSTOM", title: "System design video", date, time: "19:30", durationMin: between(30, 60), categoryId: learning.id, fields: { topic: pick(["Caching", "Load balancing", "Kafka", "Sharding"]), source: "Video" } });

    // Journal + reflection
    if (chance(0.7)) {
      const [title, content, kind, tags] = pick(JOURNAL);
      const id = await act({ type: "JOURNAL", title, date, time: "22:30" });
      if (id) {
        const journal = await db.dailyJournal.upsert({ where: { userId_date: { userId: uid, date } }, create: { userId: uid, date }, update: {} });
        await db.journalEntry.create({ data: { userId: uid, journalId: journal.id, activityId: id, title, content, kind, tags: [...tags] } });
      }
    }
    if (chance(0.5) && (date < today || nowTime > "22:45")) {
      const rid = await act({ type: "JOURNAL", title: "Daily reflection completed", date, time: "22:45" });
      await db.dailyJournal.upsert({
        where: { userId_date: { userId: uid, date } },
        create: { userId: uid, date },
        update: {},
      });
      await db.dailyJournal.update({
        where: { userId_date: { userId: uid, date } },
        data: {
          activityId: rid,
          highlight: chance(0.6) ? pick(["Hit a deadlift PR", "Solved a hard DP problem alone", "Great lab session", "Finished a book chapter", "Clean contest — 3 solves"]) : null,
          wentWell: pick(["Stayed focused during study blocks.", "Morning routine held up.", "Good energy at the gym."]),
          couldImprove: pick(["Too much time on my phone.", "Skipped revision.", "Slept late again."]),
          biggestWin: pick(["Finally understood segment trees.", "Shipped the dashboard.", "Kept the streak alive."]),
          learned: pick(["Two-pointer invariants.", "How TCP congestion control works.", "B-tree splits."]),
          tomorrowFocus: pick(["Finish DBMS assignment.", "Revise graphs.", "Leg day + 3 problems."]),
          mood: between(2, 5),
          energy: between(2, 5),
        },
      });
    }
  }

  // Revisions for some scheduled problems (spaced repetition history).
  for (const r of revisable.slice(0, Math.floor(revisable.length * 0.6))) {
    const revDate = addDays(r.date, between(1, 4));
    if (revDate >= today) continue;
    const id = await act({ type: "REVISION", title: "Revised problem", date: revDate, time: "07:40", durationMin: between(10, 25) });
    if (!id) continue;
    const confidence = between(2, 5);
    await db.problemRevision.create({ data: { userId: uid, problemId: r.id, activityId: id, confidence } });
    const p = await db.problem.update({ where: { id: r.id }, data: { revisionCount: { increment: 1 } } });
    await db.problem.update({ where: { id: p.id }, data: { nextRevisionDate: addDays(revDate, 3), revisionStatus: "SCHEDULED" } });
    await db.activity.update({ where: { id }, data: { title: `Revised: ${p.name}` } });
  }

  // Assignments & exams
  const tasks: [number, string, "ASSIGNMENT" | "QUIZ" | "MIDTERM" | "LAB" | "FINAL", number, number | null, number | null][] = [
    [0, "Process scheduling simulator", "ASSIGNMENT", -40, 18, 20], [1, "Socket programming lab", "LAB", -30, 9, 10], [2, "ER diagram for library DB", "ASSIGNMENT", -25, 17, 20],
    [3, "DFA minimisation quiz", "QUIZ", -18, 7, 10], [0, "Mid-term", "MIDTERM", -12, 41, 50], [2, "Mid-term", "MIDTERM", -10, 38, 50], [4, "SRS document", "ASSIGNMENT", -6, null, null],
    [2, "SQL query assignment", "ASSIGNMENT", 3, null, null], [1, "Subnetting quiz", "QUIZ", 6, null, null], [0, "Memory management assignment", "ASSIGNMENT", 9, null, null], [3, "Final exam", "FINAL", 40, null, null],
  ];
  for (const [si, title, kind, offset, marks, max] of tasks) {
    const s = subjects[si].s;
    const due = addDays(today, offset);
    const done = offset < 0;
    const activityId = done ? await act({ type: "ASSIGNMENT", title: `Completed: ${title} (${s.name})`, date: addDays(due, -1), time: "21:00", subjectId: s.id }) : null;
    await db.assignment.create({ data: { userId: uid, subjectId: s.id, title, kind, dueDate: due, status: marks != null ? "GRADED" : done ? "SUBMITTED" : offset < 5 ? "IN_PROGRESS" : "PENDING", marks, maxMarks: max, activityId } });
  }

  const count = await db.activity.count({ where: { userId: uid } });
  console.log(`Demo account ready: ${DEMO_EMAIL} / ${DEMO_PASSWORD}  (${count} SEED activities over ${DAYS + 1} days, timezone ${TZ})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
