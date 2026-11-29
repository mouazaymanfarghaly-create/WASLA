// ==========================================
// WASLA | وَصلة
// Firebase Application
// ==========================================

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
  collection,
  doc,
  setDoc,
  addDoc,
  getDoc,
  updateDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  serverTimestamp,
  runTransaction,
  arrayUnion
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// ==========================================
// 1. FIREBASE CONFIGURATION
// ==========================================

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

// ==========================================
// 2. GLOBAL VARIABLES
// ==========================================

let currentUser = null;
let unsubscribePosts = null;
let unsubscribeUsers = null;

const $ = (id) => document.getElementById(id);

// ==========================================
// 3. HELPER FUNCTIONS
// ==========================================

function showToast(message) {
  const toast = $("toast");
  if (!toast) return;

  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(window.waslaToastTimer);
  window.waslaToastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 3500);
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function setButtonLoading(button, loading, normalText) {
  if (!button) return;
  button.disabled = loading;
  button.textContent = loading ? "يرجى الانتظار..." : normalText;
}

function formatDate(timestamp) {
  if (!timestamp || typeof timestamp.toDate !== "function") {
    return "منذ قليل";
  }

  return timestamp.toDate().toLocaleDateString("ar-EG", {
    year: "numeric",
    month: "short",
    day: "numeric"
  });
}

function friendlyError(error) {
  const errors = {
    "auth/email-already-in-use": "هذا البريد الإلكتروني مسجل بالفعل.",
    "auth/invalid-email": "البريد الإلكتروني غير صحيح.",
    "auth/weak-password": "كلمة المرور ضعيفة. استخدم 6 أحرف على الأقل.",
    "auth/invalid-credential": "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    "auth/user-not-found": "لا يوجد حساب بهذا البريد الإلكتروني.",
    "auth/wrong-password": "كلمة المرور غير صحيحة.",
    "auth/network-request-failed": "تأكد من اتصالك بالإنترنت.",
    "permission-denied": "صلاحيات Firebase غير مكتملة. سنضبط قواعد الحماية في الخطوة التالية.",
    "unavailable": "خدمة Firebase غير متاحة حاليًا. حاول مرة أخرى."
  };

  return errors[error?.code] || error?.message || "حدث خطأ غير متوقع.";
}

// ==========================================
// 4. MODAL CONTROLS
// ==========================================

function openAuthModal(mode = "login") {
  $("authModal")?.classList.add("show");
  showAuthMode(mode);
}

function closeAuthModal() {
  $("authModal")?.classList.remove("show");
}

function showAuthMode(mode) {
  const login = $("loginForm");
  const signup = $("signupForm");

  if (!login || !signup) return;

  login.style.display = mode === "login" ? "block" : "none";
  signup.style.display = mode === "signup" ? "block" : "none";
}

$("loginOpenBtn")?.addEventListener("click", () => openAuthModal("login"));
$("signupOpenBtn")?.addEventListener("click", () => openAuthModal("signup"));
$("heroJoinBtn")?.addEventListener("click", () => openAuthModal("signup"));
$("closeAuthBtn")?.addEventListener("click", closeAuthModal);

$("showSignupBtn")?.addEventListener("click", () => showAuthMode("signup"));
$("showLoginBtn")?.addEventListener("click", () => showAuthMode("login"));

$("authModal")?.addEventListener("click", (event) => {
  if (event.target === $("authModal")) closeAuthModal();
});

// ==========================================
// 5. SIGN UP
// ==========================================

$("signupBtn")?.addEventListener("click", async () => {
  const name = $("signupName").value.trim();
  const email = $("signupEmail").value.trim();
  const password = $("signupPassword").value;
  const skill = $("signupSkill").value.trim();

  if (!name || !email || !password) {
    showToast("من فضلك أكمل الاسم والبريد الإلكتروني وكلمة المرور.");
    return;
  }

  if (password.length < 6) {
    showToast("كلمة المرور يجب ألا تقل عن 6 أحرف.");
    return;
  }

  const button = $("signupBtn");
  setButtonLoading(button, true, "إنشاء الحساب");

  try {
    const result = await createUserWithEmailAndPassword(
      auth,
      email,
      password
    );

    await setDoc(doc(db, "users", result.user.uid), {
      name,
      email,
      skill,
      role: "user",
      createdAt: serverTimestamp()
    });

    closeAuthModal();
    showToast("مرحبًا بك في مجتمع وَصلة! تم إنشاء حسابك.");
  } catch (error) {
    showToast(friendlyError(error));
  } finally {
    setButtonLoading(button, false, "إنشاء الحساب");
  }
});

// ==========================================
// 6. LOGIN
// ==========================================

$("loginBtn")?.addEventListener("click", async () => {
  const email = $("loginEmail").value.trim();
  const password = $("loginPassword").value;

  if (!email || !password) {
    showToast("اكتب البريد الإلكتروني وكلمة المرور.");
    return;
  }

  const button = $("loginBtn");
  setButtonLoading(button, true, "تسجيل الدخول");

  try {
    await signInWithEmailAndPassword(auth, email, password);
    closeAuthModal();
    showToast("تم تسجيل الدخول بنجاح.");
  } catch (error) {
    showToast(friendlyError(error));
  } finally {
    setButtonLoading(button, false, "تسجيل الدخول");
  }
});

// ==========================================
// 7. LOGOUT
// ==========================================

$("logoutBtn")?.addEventListener("click", async () => {
  try {
    await signOut(auth);
    showToast("تم تسجيل الخروج.");
  } catch (error) {
    showToast(friendlyError(error));
  }
});

// ==========================================
// 8. AUTH STATE
// ==========================================

onAuthStateChanged(auth, async (user) => {
  currentUser = user;

  const loginButton = $("loginOpenBtn");
  const signupButton = $("signupOpenBtn");
  const userArea = $("userArea");
  const userName = $("navUserName");
  const postHint = $("postHint");
  const postText = $("postText");

  if (user) {
    if (loginButton) loginButton.style.display = "none";
    if (signupButton) signupButton.style.display = "none";
    if (userArea) userArea.classList.add("show");

    let name = user.displayName || user.email;

    try {
      const profile = await getDoc(doc(db, "users", user.uid));
      if (profile.exists()) {
        name = profile.data().name || name;
      }
    } catch (error) {
      console.error("Profile read error:", error);
    }

    if (userName) userName.textContent = `أهلًا، ${name}`;
    if (postHint) postHint.textContent = "شارك فكرة أو مهارة مع المجتمع.";
    if (postText) postText.placeholder = "اكتب مشاركتك التعليمية هنا...";
  } else {
    if (loginButton) loginButton.style.display = "";
    if (signupButton) signupButton.style.display = "";
    if (userArea) userArea.classList.remove("show");

    if (postHint) postHint.textContent = "سجّل الدخول للمشاركة مع المجتمع.";
    if (postText) postText.placeholder = "ما المهارة التي تستطيع تعليمها؟ أو ماذا تريد أن تتعلم؟";
  }

  listenToPosts();
});

// ==========================================
// 9. CREATE A POST
// ==========================================

$("publishBtn")?.addEventListener("click", async () => {
  if (!currentUser) {
    showToast("سجّل الدخول أولًا حتى تتمكن من النشر.");
    openAuthModal("login");
    return;
  }

  const text = $("postText").value.trim();

  if (text.length < 3) {
    showToast("اكتب مشاركة أطول قليلًا.");
    return;
  }

  if (text.length > 2000) {
    showToast("المشاركة طويلة جدًا. الحد الأقصى 2000 حرف.");
    return;
  }

  const button = $("publishBtn");
  setButtonLoading(button, true, "نشر المشاركة");

  try {
    const profile = await getDoc(doc(db, "users", currentUser.uid));
    const name = profile.exists()
      ? profile.data().name || "عضو وَصلة"
      : "عضو وَصلة";

    await addDoc(collection(db, "posts"), {
      text,
      authorId: currentUser.uid,
      authorName: name,
      likes: [],
      createdAt: serverTimestamp()
    });

    $("postText").value = "";
    showToast("تم نشر مشاركتك بنجاح!");
  } catch (error) {
    showToast(friendlyError(error));
  } finally {
    setButtonLoading(button, false, "نشر المشاركة");
  }
});

// ==========================================
// 10. LOAD POSTS
// ==========================================

function listenToPosts() {
  if (unsubscribePosts) {
    unsubscribePosts();
    unsubscribePosts = null;
  }

  const container = $("postsContainer");
  if (!container) return;

  const postsQuery = query(
    collection(db, "posts"),
    orderBy("createdAt", "desc"),
    limit(40)
  );

  unsubscribePosts = onSnapshot(postsQuery, (snapshot) => {
    $("postCount").textContent = snapshot.size.toLocaleString("en-US");

    if (snapshot.empty) {
      container.innerHTML = `
        <div class="empty-state">
          <div style="font-size:35px">🌿</div>
          <strong>كن أول من يشارك المعرفة!</strong>
          <div>اكتب أول مشاركة تعليمية في مجتمع وَصلة.</div>
        </div>
      `;
      return;
    }

    container.innerHTML = "";

    snapshot.forEach((postDocument) => {
      const post = postDocument.data();
      const postId = postDocument.id;
      const likes = Array.isArray(post.likes) ? post.likes : [];
      const liked = currentUser && likes.includes(currentUser.uid);
      const initial = (post.authorName || "و").trim().charAt(0);

      const article = document.createElement("article");
      article.className = "post";

      article.innerHTML = `
        <div class="post-head">
          <div class="avatar">${escapeHTML(initial)}</div>
          <div>
            <strong>${escapeHTML(post.authorName || "عضو وَصلة")}</strong>
            <small>${formatDate(post.createdAt)}</small>
          </div>
        </div>

        <div class="post-content">${escapeHTML(post.text)}</div>

        <div class="post-actions">
          <button class="text-action like-button" data-post-id="${escapeHTML(postId)}">
            ${liked ? "❤️" : "🤍"} ${likes.length} إعجاب
          </button>
          <span class="text-action">🌱 مجتمع وَصلة</span>
        </div>
      `;

      container.appendChild(article);
    });
  }, (error) => {
    console.error("Posts listener error:", error);
    showToast(friendlyError(error));
  });
}

// ==========================================
// 11. LIKE A POST
// ==========================================

$("postsContainer")?.addEventListener("click", async (event) => {
  const button = event.target.closest(".like-button");
  if (!button) return;

  if (!currentUser) {
    showToast("سجّل الدخول للإعجاب بالمشاركة.");
    openAuthModal("login");
    return;
  }

  const postId = button.dataset.postId;
  if (!postId) return;

  try {
    const postRef = doc(db, "posts", postId);

    await runTransaction(db, async (transaction) => {
      const postSnapshot = await transaction.get(postRef);

      if (!postSnapshot.exists()) {
        throw new Error("المشاركة غير موجودة.");
      }

      const likes = postSnapshot.data().likes || [];
      const alreadyLiked = likes.includes(currentUser.uid);

      if (alreadyLiked) {
        transaction.update(postRef, {
          likes: likes.filter((uid) => uid !== currentUser.uid)
        });
      } else {
        transaction.update(postRef, {
          likes: arrayUnion(currentUser.uid)
        });
      }
    });
  } catch (error) {
    showToast(friendlyError(error));
  }
});

// ==========================================
// 12. VISITOR COUNTER
// Starts at 100
// One count per browser tab session
// ==========================================

async function updateVisitorCounter() {
  const counterElement = $("visitorCount");
  const counterRef = doc(db, "stats", "visitors");

  const sessionKey = "wasla_visitor_counted_v1";
  let alreadyCounted = false;

  try {
    alreadyCounted = sessionStorage.getItem(sessionKey) === "yes";
  } catch (error) {
    console.warn("Session storage unavailable:", error);
  }

  try {
    const total = await runTransaction(db, async (transaction) => {
      const counterSnapshot = await transaction.get(counterRef);

      // First initialization: start at exactly 100.
      if (!counterSnapshot.exists()) {
        transaction.set(counterRef, {
          count: 100,
          updatedAt: serverTimestamp()
        });

        return 100;
      }

      const currentCount = Number(counterSnapshot.data().count || 100);

      // Count a new browser session once.
      if (!alreadyCounted) {
        const nextCount = currentCount + 1;

        transaction.update(counterRef, {
          count: nextCount,
          updatedAt: serverTimestamp()
        });

        return nextCount;
      }

      return currentCount;
    });

    if (counterElement) {
      counterElement.textContent = total.toLocaleString("en-US");
    }

    try {
      sessionStorage.setItem(sessionKey, "yes");
    } catch (error) {
      console.warn("Could not save visitor session:", error);
    }

  } catch (error) {
    console.error("Visitor counter error:", error);

    // Temporary visual fallback only.
    if (counterElement) {
      counterElement.textContent = "100";
    }

    showToast("عداد الزوار يحتاج إلى ضبط صلاحيات Firestore.");
  }
}

// ==========================================
// 13. MEMBERS COUNTER
// ==========================================

function listenToMembers() {
  if (unsubscribeUsers) unsubscribeUsers();

  unsubscribeUsers = onSnapshot(
    collection(db, "users"),
    (snapshot) => {
      $("memberCount").textContent =
        snapshot.size.toLocaleString("en-US");
    },
    (error) => {
      console.error("Members counter error:", error);
      $("memberCount").textContent = "—";
    }
  );
}

// ==========================================
// 14. START APPLICATION
// ==========================================

async function startWASLA() {
  $("visitorCount").textContent = "100";
  $("memberCount").textContent = "—";
  $("postCount").textContent = "—";

  await updateVisitorCounter();
  listenToMembers();
}

startWASLA();

console.log("WASLA Firebase application initialized.");
