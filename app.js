import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";

import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  collection,
  addDoc,
  query,
  orderBy,
  limit,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  increment
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyDApxnACxwnDzjiKrzxpNWfNAQqiXBpAtc",
  authDomain: "wasla-6f669.firebaseapp.com",
  projectId: "wasla-6f669",
  storageBucket: "wasla-6f669.firebasestorage.app",
  messagingSenderId: "599464936491",
  appId: "1:599464936491:web:246608fc11e27a9876d66e"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const $ = id => document.getElementById(id);

let currentUser = null;
let unsubscribePosts = null;
let unsubscribeMembers = null;
let toastTimer = null;

$("currentYear").textContent = new Date().getFullYear();

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3500);
}

function openModal(mode = "login") {
  $("authModal").classList.add("show");
  showMode(mode);
}

function closeModal() {
  $("authModal").classList.remove("show");
}

function showMode(mode) {
  $("loginForm").style.display = mode === "login" ? "block" : "none";
  $("signupForm").style.display = mode === "signup" ? "block" : "none";
}

function friendlyError(error) {
  const messages = {
    "auth/email-already-in-use": "البريد الإلكتروني مسجل بالفعل.",
    "auth/invalid-email": "البريد الإلكتروني غير صحيح.",
    "auth/weak-password": "كلمة المرور يجب أن تكون 6 أحرف على الأقل.",
    "auth/invalid-credential": "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    "auth/network-request-failed": "تحقق من اتصال الإنترنت.",
    "permission-denied": "Firebase رفض العملية بسبب قواعد الصلاحيات."
  };

  return messages[error.code] || error.message || "حدث خطأ غير متوقع.";
}

// Modal buttons
$("loginOpenBtn").addEventListener("click", () => openModal("login"));
$("signupOpenBtn").addEventListener("click", () => openModal("signup"));
$("heroJoinBtn").addEventListener("click", () => openModal("signup"));
$("closeAuthBtn").addEventListener("click", closeModal);
$("showSignupBtn").addEventListener("click", () => showMode("signup"));
$("showLoginBtn").addEventListener("click", () => showMode("login"));

$("authModal").addEventListener("click", event => {
  if (event.target === $("authModal")) closeModal();
});

// Sign up
$("signupBtn").addEventListener("click", async () => {
  const name = $("signupName").value.trim();
  const email = $("signupEmail").value.trim();
  const password = $("signupPassword").value;
  const skill = $("signupSkill").value.trim();

  if (!name || !email || !password) {
    toast("أكمل الاسم والبريد الإلكتروني وكلمة المرور.");
    return;
  }

  if (password.length < 6) {
    toast("كلمة المرور يجب ألا تقل عن 6 أحرف.");
    return;
  }

  const button = $("signupBtn");
  button.disabled = true;
  button.textContent = "جارٍ إنشاء الحساب...";

  try {
    const result = await createUserWithEmailAndPassword(auth, email, password);

    await setDoc(doc(db, "users", result.user.uid), {
      name,
      email,
      skill,
      role: "user",
      createdAt: serverTimestamp()
    });

    closeModal();
    toast("أهلًا بك في مجتمع وَصلة!");
  } catch (error) {
    console.error(error);
    toast(friendlyError(error));
  } finally {
    button.disabled = false;
    button.textContent = "إنشاء الحساب";
  }
});

// Login
$("loginBtn").addEventListener("click", async () => {
  const email = $("loginEmail").value.trim();
  const password = $("loginPassword").value;

  if (!email || !password) {
    toast("اكتب البريد الإلكتروني وكلمة المرور.");
    return;
  }

  const button = $("loginBtn");
  button.disabled = true;
  button.textContent = "جارٍ تسجيل الدخول...";

  try {
    await signInWithEmailAndPassword(auth, email, password);
    closeModal();
    toast("تم تسجيل الدخول بنجاح.");
  } catch (error) {
    console.error(error);
    toast(friendlyError(error));
  } finally {
    button.disabled = false;
    button.textContent = "تسجيل الدخول";
  }
});

// Logout
$("logoutBtn").addEventListener("click", async () => {
  try {
    await signOut(auth);
    toast("تم تسجيل الخروج.");
  } catch (error) {
    toast(friendlyError(error));
  }
});

// Authentication state
onAuthStateChanged(auth, async user => {
  currentUser = user;

  if (user) {
    $("loginOpenBtn").style.display = "none";
    $("signupOpenBtn").style.display = "none";
    $("userArea").classList.add("show");

    let name = user.email || "عضو وَصلة";

    try {
      const profile = await getDoc(doc(db, "users", user.uid));
      if (profile.exists()) name = profile.data().name || name;
    } catch (error) {
      console.error("Profile:", error);
    }

    $("navUserName").textContent = `أهلًا، ${name}`;
    $("postHint").textContent = "شارك فكرة أو مهارة مع المجتمع.";
  } else {
    $("loginOpenBtn").style.display = "";
    $("signupOpenBtn").style.display = "";
    $("userArea").classList.remove("show");
    $("postHint").textContent = "سجّل الدخول للمشاركة مع المجتمع.";
  }

  loadPosts();
});

// Publish post
$("publishBtn").addEventListener("click", async () => {
  if (!currentUser) {
    toast("سجّل الدخول أولًا.");
    openModal("login");
    return;
  }

  const text = $("postText").value.trim();

  if (text.length < 3) {
    toast("اكتب مشاركة أطول قليلًا.");
    return;
  }

  if (text.length > 2000) {
    toast("الحد الأقصى للمشاركة 2000 حرف.");
    return;
  }

  const button = $("publishBtn");
  button.disabled = true;
  button.textContent = "جارٍ النشر...";

  try {
    const profile = await getDoc(doc(db, "users", currentUser.uid));
    const name = profile.exists()
      ? profile.data().name || "عضو وَصلة"
      : currentUser.email;

    await addDoc(collection(db, "posts"), {
      text,
      authorId: currentUser.uid,
      authorName: name,
      likes: [],
      createdAt: serverTimestamp()
    });

    $("postText").value = "";
    toast("تم نشر مشاركتك!");
  } catch (error) {
    console.error(error);
    toast(friendlyError(error));
  } finally {
    button.disabled = false;
    button.textContent = "نشر المشاركة";
  }
});

// Load posts
function loadPosts() {
  if (unsubscribePosts) unsubscribePosts();

  const postsQuery = query(
    collection(db, "posts"),
    orderBy("createdAt", "desc"),
    limit(40)
  );

  unsubscribePosts = onSnapshot(postsQuery, snapshot => {
    $("postCount").textContent = snapshot.size.toLocaleString("en-US");

    if (snapshot.empty) {
      $("postsContainer").innerHTML =
        '<div class="empty">🌿<br>كن أول من يشارك المعرفة في مجتمع وَصلة.</div>';
      return;
    }

    $("postsContainer").innerHTML = "";

    snapshot.forEach(postDoc => {
      const post = postDoc.data();
      const likes = Array.isArray(post.likes) ? post.likes : [];
      const liked = currentUser && likes.includes(currentUser.uid);

      const article = document.createElement("article");
      article.className = "post";

      const head = document.createElement("div");
      head.className = "post-head";

      const avatar = document.createElement("div");
      avatar.className = "avatar";
      avatar.textContent = (post.authorName || "و").charAt(0);

      const details = document.createElement("div");
      const author = document.createElement("strong");
      author.textContent = post.authorName || "عضو وَصلة";

      const date = document.createElement("small");
      date.textContent = post.createdAt?.toDate
        ? post.createdAt.toDate().toLocaleDateString("ar-EG")
        : "منذ قليل";

      details.append(author, date);
      head.append(avatar, details);

      const content = document.createElement("div");
      content.className = "post-content";
      content.textContent = post.text || "";

      const actions = document.createElement("div");
      actions.className = "post-actions";

      const like = document.createElement("button");
      like.className = "text-btn";
      like.dataset.postId = postDoc.id;
      like.textContent = `${liked ? "❤️" : "🤍"} ${likes.length} إعجاب`;

      actions.appendChild(like);
      article.append(head, content, actions);
      $("postsContainer").appendChild(article);
    });
  }, error => {
    console.error("Posts error:", error);
    toast(friendlyError(error));
  });
}

// Likes
$("postsContainer").addEventListener("click", async event => {
  const button = event.target.closest("button[data-post-id]");
  if (!button) return;

  if (!currentUser) {
    toast("سجّل الدخول للإعجاب.");
    openModal("login");
    return;
  }

  const postRef = doc(db, "posts", button.dataset.postId);

  try {
    await runTransaction(db, async transaction => {
      const snapshot = await transaction.get(postRef);
      if (!snapshot.exists()) return;

      const likes = snapshot.data().likes || [];
      const hasLiked = likes.includes(currentUser.uid);

      transaction.update(postRef, {
        likes: hasLiked
          ? likes.filter(id => id !== currentUser.uid)
          : [...likes, currentUser.uid]
      });
    });
  } catch (error) {
    console.error(error);
    toast(friendlyError(error));
  }
});

// Visitor counter
async function startVisitorCounter() {
  const ref = doc(db, "stats", "visitors");
  const key = "wasla_counted_v2";

  let counted = false;
  try {
    counted = sessionStorage.getItem(key) === "yes";
  } catch (_) {}

  try {
    const total = await runTransaction(db, async transaction => {
      const snapshot = await transaction.get(ref);

      if (!snapshot.exists()) {
        transaction.set(ref, {
          count: 100,
          updatedAt: serverTimestamp()
        });
        return 100;
      }

      const current = Number(snapshot.data().count || 100);

      if (!counted) {
        transaction.update(ref, {
          count: increment(1),
          updatedAt: serverTimestamp()
        });
        return current + 1;
      }

      return current;
    });

    $("visitorCount").textContent = total.toLocaleString("en-US");

    try {
      sessionStorage.setItem(key, "yes");
    } catch (_) {}
  } catch (error) {
    console.error("Counter error:", error);
    $("visitorCount").textContent = "100";
  }
}

// Members counter
function startMembersCounter() {
  if (unsubscribeMembers) unsubscribeMembers();

  unsubscribeMembers = onSnapshot(
    collection(db, "users"),
    snapshot => {
      $("memberCount").textContent = snapshot.size.toLocaleString("en-US");
    },
    error => {
      console.error("Members error:", error);
      $("memberCount").textContent = "—";
    }
  );
}

// Start
async function startApp() {
  await startVisitorCounter();
  startMembersCounter();
}

startApp().catch(error => {
  console.error("WASLA startup error:", error);
});

console.log("WASLA is ready.");
