import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  getFirestore,
  collection,
  doc,
  setDoc,
  getDoc,
  addDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  runTransaction,
  serverTimestamp,
  increment
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// ======================================
// 1. FIREBASE CONFIGURATION
// ======================================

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

// ======================================
// 2. GLOBAL VARIABLES
// ======================================

let currentUser = null;
let currentUserProfile = null;
let postsUnsubscribe = null;
const commentListeners = new Map();

const $ = (id) => document.getElementById(id);

$("currentYear").textContent = new Date().getFullYear();

// ======================================
// 3. NOTIFICATIONS
// ======================================

let toastTimer;

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.style.display = "block";

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.style.display = "none";
  }, 3500);
}

function friendlyError(error) {
  const messages = {
    "auth/email-already-in-use": "هذا البريد الإلكتروني مسجل بالفعل.",
    "auth/invalid-email": "البريد الإلكتروني غير صحيح.",
    "auth/weak-password": "كلمة المرور ضعيفة. استخدم 6 أحرف على الأقل.",
    "auth/invalid-credential": "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    "auth/user-not-found": "لا يوجد حساب بهذا البريد.",
    "auth/wrong-password": "كلمة المرور غير صحيحة.",
    "auth/too-many-requests": "محاولات كثيرة. حاول مرة أخرى لاحقًا.",
    "permission-denied": "ليس لديك صلاحية لتنفيذ العملية.",
    "unavailable": "تعذر الاتصال بالخدمة. تحقق من الإنترنت."
  };

  return messages[error.code] || "حدث خطأ. حاول مرة أخرى.";
}

// ======================================
// 4. AUTHENTICATION MODAL
// ======================================

function openAuth(mode = "login") {
  $("authModal").classList.add("show");
  showAuthMode(mode);
}

function closeAuth() {
  $("authModal").classList.remove("show");
}

function showAuthMode(mode) {
  $("loginPanel").classList.toggle("hidden", mode !== "login");
  $("signupPanel").classList.toggle("hidden", mode !== "signup");
}

$("loginOpenBtn").addEventListener("click", () => openAuth("login"));
$("signupOpenBtn").addEventListener("click", () => openAuth("signup"));
$("heroJoinBtn").addEventListener("click", () => {
  if (!currentUser) openAuth("signup");
});

$("closeAuthBtn").addEventListener("click", closeAuth);

$("authModal").addEventListener("click", (event) => {
  if (event.target === $("authModal")) closeAuth();
});

$("showSignupBtn").addEventListener("click", () => showAuthMode("signup"));
$("showLoginBtn").addEventListener("click", () => showAuthMode("login"));

// ======================================
// 5. SIGN UP
// ======================================

$("signupForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const name = $("signupName").value.trim();
  const email = $("signupEmail").value.trim();
  const password = $("signupPassword").value;
  const skill = $("signupSkill").value.trim();

  if (!name || !email || password.length < 6) {
    showToast("راجع البيانات المطلوبة.");
    return;
  }

  const button = $("signupBtn");
  button.disabled = true;
  button.textContent = "جاري إنشاء الحساب...";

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

    $("signupForm").reset();
    closeAuth();
    showToast("تم إنشاء حسابك بنجاح! أهلًا بك في وَصلة.");

  } catch (error) {
    console.error("Signup error:", error);
    showToast(friendlyError(error));
  } finally {
    button.disabled = false;
    button.textContent = "إنشاء الحساب";
  }
});

// ======================================
// 6. LOGIN
// ======================================

$("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = $("loginEmail").value.trim();
  const password = $("loginPassword").value;

  const button = $("loginBtn");
  button.disabled = true;
  button.textContent = "جاري الدخول...";

  try {
    await signInWithEmailAndPassword(auth, email, password);

    $("loginForm").reset();
    closeAuth();
    showToast("تم تسجيل الدخول بنجاح.");

  } catch (error) {
    console.error("Login error:", error);
    showToast(friendlyError(error));
  } finally {
    button.disabled = false;
    button.textContent = "تسجيل الدخول";
  }
});

// ======================================
// 7. LOGOUT
// ======================================

$("logoutBtn").addEventListener("click", async () => {
  try {
    await signOut(auth);
    showToast("تم تسجيل الخروج.");
  } catch (error) {
    showToast(friendlyError(error));
  }
});

// ======================================
// 8. AUTH STATE
// ======================================

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  currentUserProfile = null;

  if (user) {
    try {
      const profile = await getDoc(doc(db, "users", user.uid));

      if (profile.exists()) {
        currentUserProfile = profile.data();
      }
    } catch (error) {
      console.error("Profile error:", error);
    }

    $("userArea").classList.remove("hidden");
    $("guestArea").classList.add("hidden");

    $("navUserName").textContent =
      currentUserProfile?.name || user.email;

    $("postHint").textContent = "شارك أفكارك مع مجتمع وَصلة";
  } else {
    $("userArea").classList.add("hidden");
    $("guestArea").classList.remove("hidden");

    $("postHint").textContent = "سجّل الدخول للمشاركة في المجتمع";
  }

  renderPosts();
});

// ======================================
// 9. VISITOR COUNTER
// ======================================

async function initializeVisitorCounter() {
  const counterRef = doc(db, "stats", "visitors");

  try {
    let alreadyCounted = false;

    try {
      alreadyCounted =
        sessionStorage.getItem("wasla_counted_v3") === "yes";
    } catch (_) {}

    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(counterRef);

      if (!snapshot.exists()) {
        transaction.set(counterRef, {
          count: 100,
          updatedAt: serverTimestamp()
        });
      } else if (!alreadyCounted) {
        transaction.update(counterRef, {
          count: increment(1),
          updatedAt: serverTimestamp()
        });
      }
    });

    try {
      sessionStorage.setItem("wasla_counted_v3", "yes");
    } catch (_) {}

    onSnapshot(counterRef, (snapshot) => {
      if (snapshot.exists()) {
        $("visitorCount").textContent =
          Number(snapshot.data().count || 100).toLocaleString("en-US");
      }
    }, (error) => {
      console.error("Visitor counter:", error);
    });

  } catch (error) {
    console.error("Visitor counter error:", error);
  }
}

initializeVisitorCounter();

// ======================================
// 10. POSTS
// ======================================

function renderPosts() {
  const postsContainer = $("postsContainer");

  if (postsUnsubscribe) {
    postsUnsubscribe();
    postsUnsubscribe = null;
  }

  const postsQuery = query(
    collection(db, "posts"),
    orderBy("createdAt", "desc"),
    limit(40)
  );

  postsUnsubscribe = onSnapshot(postsQuery, (snapshot) => {
    $("postCount").textContent = snapshot.size.toLocaleString("en-US");

    if (snapshot.empty) {
      postsContainer.innerHTML =
        '<div class="empty-state">لا توجد منشورات حتى الآن. كن أول من يشارك!</div>';
      return;
    }

    postsContainer.replaceChildren();

    snapshot.forEach((postSnapshot) => {
      const post = postSnapshot.data();

      postsContainer.appendChild(
        createPostElement(postSnapshot.id, post)
      );
    });

  }, (error) => {
    console.error("Posts error:", error);
    postsContainer.textContent = "تعذر تحميل المنشورات.";
  });
}

// ======================================
// 11. CREATE POST ELEMENT
// ======================================

function createPostElement(postId, post) {
  const card = document.createElement("article");
  card.className = "post-card";

  const header = document.createElement("div");
  header.className = "post-header";

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.textContent = (post.authorName || "م").charAt(0);

  const authorInfo = document.createElement("div");

  const author = document.createElement("div");
  author.className = "post-author";
  author.textContent = post.authorName || "عضو في وَصلة";

  const time = document.createElement("div");
  time.className = "post-time";
  time.textContent = formatDate(post.createdAt);

  authorInfo.append(author, time);
  header.append(avatar, authorInfo);

  const text = document.createElement("div");
  text.className = "post-text";
  text.textContent = post.text || "";

  const actions = document.createElement("div");
  actions.className = "post-actions";

  const likeButton = document.createElement("button");
  likeButton.className = "action-btn";

  const likes = Array.isArray(post.likes) ? post.likes : [];
  const liked = currentUser && likes.includes(currentUser.uid);

  likeButton.textContent =
    `${liked ? "♥" : "♡"} إعجاب (${likes.length})`;

  if (liked) likeButton.classList.add("liked");

  likeButton.addEventListener("click", () => toggleLike(postId));

  const commentLabel = document.createElement("span");
  commentLabel.className = "muted";
  commentLabel.textContent = "التعليقات";

  actions.append(likeButton, commentLabel);

  const commentsSection = document.createElement("section");
  commentsSection.className = "comments-section";

  const commentsTitle = document.createElement("div");
  commentsTitle.className = "comments-title";
  commentsTitle.textContent = "التعليقات";

  const commentsList = document.createElement("div");
  commentsList.className = "comments-list";
  commentsList.textContent = "جاري تحميل التعليقات...";

  commentsSection.append(commentsTitle, commentsList);

  if (currentUser) {
    const commentForm = document.createElement("form");
    commentForm.className = "comment-form";

    const commentInput = document.createElement("input");
    commentInput.type = "text";
    commentInput.maxLength = 500;
    commentInput.placeholder = "اكتب تعليقك...";
    commentInput.required = true;

    const submitButton = document.createElement("button");
    submitButton.type = "submit";
    submitButton.className = "btn btn-green";
    submitButton.textContent = "إرسال";

    commentForm.append(commentInput, submitButton);

    commentForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      const commentText = commentInput.value.trim();

      if (!commentText) return;

      submitButton.disabled = true;

      try {
        await addDoc(
          collection(db, "posts", postId, "comments"),
          {
            text: commentText,
            authorId: currentUser.uid,
            authorName:
              currentUserProfile?.name || currentUser.email,
            createdAt: serverTimestamp()
          }
        );

        commentInput.value = "";
        showToast("تم نشر تعليقك.");

      } catch (error) {
        console.error("Comment error:", error);
        showToast(friendlyError(error));
      } finally {
        submitButton.disabled = false;
      }
    });

    commentsSection.appendChild(commentForm);

  } else {
    const loginMessage = document.createElement("p");
    loginMessage.className = "muted";
    loginMessage.textContent = "سجّل الدخول حتى تتمكن من كتابة تعليق.";
    commentsSection.appendChild(loginMessage);
  }

  card.append(header, text, actions, commentsSection);

  listenToComments(postId, commentsList);

  return card;
}

// ======================================
// 12. LIKE SYSTEM
// ======================================

async function toggleLike(postId) {
  if (!currentUser) {
    showToast("سجّل الدخول أولًا للإعجاب بالمنشورات.");
    openAuth("login");
    return;
  }

  try {
    const postRef = doc(db, "posts", postId);

    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(postRef);

      if (!snapshot.exists()) return;

      const likes = snapshot.data().likes || [];
      const alreadyLiked = likes.includes(currentUser.uid);

      const updatedLikes = alreadyLiked
        ? likes.filter((id) => id !== currentUser.uid)
        : [...likes, currentUser.uid];

      transaction.update(postRef, {
        likes: updatedLikes
      });
    });

  } catch (error) {
    console.error("Like error:", error);
    showToast(friendlyError(error));
  }
}

// ======================================
// 13. COMMENTS LIVE LISTENER
// ======================================

function listenToComments(postId, container) {
  if (commentListeners.has(postId)) {
    commentListeners.get(postId)();
  }

  const commentsQuery = query(
    collection(db, "posts", postId, "comments"),
    orderBy("createdAt", "asc"),
    limit(100)
  );

  const unsubscribe = onSnapshot(commentsQuery, (snapshot) => {
    container.replaceChildren();

    if (snapshot.empty) {
      const empty = document.createElement("div");
      empty.className = "muted";
      empty.textContent = "لا توجد تعليقات حتى الآن.";
      container.appendChild(empty);
      return;
    }

    snapshot.forEach((commentSnapshot) => {
      const comment = commentSnapshot.data();

      const item = document.createElement("div");
      item.className = "comment-item";

      const author = document.createElement("div");
      author.className = "comment-author";
      author.textContent = comment.authorName || "عضو";

      const commentText = document.createElement("div");
      commentText.className = "comment-text";
      commentText.textContent = comment.text || "";

      const date = document.createElement("div");
      date.className = "comment-time";
      date.textContent = formatDate(comment.createdAt);

      item.append(author, commentText, date);
      container.appendChild(item);
    });

  }, (error) => {
    console.error("Comments listener:", error);
    container.textContent = "تعذر تحميل التعليقات.";
  });

  commentListeners.set(postId, unsubscribe);
}

// ======================================
// 14. PUBLISH POST
// ======================================

$("publishBtn").addEventListener("click", async () => {
  if (!currentUser) {
    showToast("سجّل الدخول أولًا لنشر منشور.");
    openAuth("login");
    return;
  }

  const text = $("postText").value.trim();

  if (text.length < 3) {
    showToast("اكتب منشورًا أطول قليلًا.");
    return;
  }

  if (text.length > 2000) {
    showToast("المنشور طويل جدًا.");
    return;
  }

  const button = $("publishBtn");
  button.disabled = true;
  button.textContent = "جاري النشر...";

  try {
    await addDoc(collection(db, "posts"), {
      text,
      authorId: currentUser.uid,
      authorName:
        currentUserProfile?.name || currentUser.email,
      likes: [],
      createdAt: serverTimestamp()
    });

    $("postText").value = "";
    showToast("تم نشر منشورك بنجاح.");

  } catch (error) {
    console.error("Publish error:", error);
    showToast(friendlyError(error));
  } finally {
    button.disabled = false;
    button.textContent = "نشر المنشور";
  }
});

// ======================================
// 15. DATE FORMAT
// ======================================

function formatDate(timestamp) {
  if (!timestamp || !timestamp.toDate) {
    return "الآن";
  }

  return timestamp.toDate().toLocaleString("ar-EG", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

console.log("WASLA application initialized successfully.");
