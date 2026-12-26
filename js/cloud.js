/**
 * PC TRADE MANAGER — Supabase Cloud Auth & Real-Time Sync
 * Syncs shop data (including compressed product photos) between Phone & PC automatically.
 * Protected by PostgreSQL Row Level Security (auth.uid() = user_id).
 */
window.Cloud = (() => {
  const SUPABASE_URL = "https://ynbjimpmzvojdbmskwzp.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_9-SSRv_r4VilRFbKCotg7w_uYUpalgM";

  let client = null;
  let currentUser = null;
  let realtimeChannel = null;
  let pushTimer = null;
  let isApplyingRemote = false;
  let lastLocalPushTs = 0;

  let onStatusChange = () => {};
  let onRemoteState = () => {};

  function getClient() {
    if (!client && window.supabase && typeof window.supabase.createClient === "function") {
      client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
    }
    return client;
  }

  function emitStatus(status, detail = "") {
    onStatusChange({ status, detail, user: currentUser });
  }

  async function pullFromCloud() {
    const sb = getClient();
    if (!sb || !currentUser) return;

    emitStatus("syncing", "กำลังดึงข้อมูลจากคลาวด์...");
    const { data, error } = await sb
      .from("user_erp_state")
      .select("state, updated_at")
      .eq("user_id", currentUser.id)
      .maybeSingle();

    if (error) {
      emitStatus("error", error.message);
      return;
    }

    if (data && data.state && Array.isArray(data.state.inventory)) {
      isApplyingRemote = true;
      try {
        onRemoteState(data.state);
      } finally {
        isApplyingRemote = false;
      }
      emitStatus("synced", "ซิงก์แล้ว");
    } else {
      // Cloud is empty for this account -> push current local data up so nothing is lost
      await pushNow(window.Store.getState());
    }
  }

  async function pushNow(stateObj) {
    const sb = getClient();
    if (!sb || !currentUser || isApplyingRemote) return;

    emitStatus("syncing", "กำลังบันทึกขึ้นคลาวด์...");
    lastLocalPushTs = Date.now();

    const { error } = await sb.from("user_erp_state").upsert(
      {
        user_id: currentUser.id,
        state: stateObj,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

    if (error) {
      emitStatus("error", error.message);
    } else {
      emitStatus("synced", "ซิงก์แล้ว");
    }
  }

  function schedulePush(stateObj) {
    if (!currentUser || isApplyingRemote) return;
    emitStatus("syncing", "กำลังซิงก์...");
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushNow(stateObj);
    }, 450);
  }

  function subscribeRealtime() {
    const sb = getClient();
    if (!sb || !currentUser) return;
    if (realtimeChannel) {
      sb.removeChannel(realtimeChannel);
      realtimeChannel = null;
    }

    realtimeChannel = sb
      .channel(`erp-sync-${currentUser.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "user_erp_state",
          filter: `user_id=eq.${currentUser.id}`,
        },
        (payload) => {
          // Ignore echo of our own write within 1.5s
          if (Date.now() - lastLocalPushTs < 1500) return;
          const nextState = payload?.new?.state;
          if (nextState && Array.isArray(nextState.inventory)) {
            isApplyingRemote = true;
            try {
              onRemoteState(nextState);
              emitStatus("synced", "อัปเดตจากอุปกรณ์อื่นแล้ว");
            } finally {
              isApplyingRemote = false;
            }
          }
        }
      )
      .subscribe();
  }

  async function handleSession(session) {
    const prevUserId = currentUser?.id || null;
    currentUser = session?.user || null;

    if (currentUser) {
      if (prevUserId !== currentUser.id) {
        await pullFromCloud();
        subscribeRealtime();
      } else {
        emitStatus("synced", "ซิงก์แล้ว");
      }
    } else {
      const sb = getClient();
      if (sb && realtimeChannel) {
        sb.removeChannel(realtimeChannel);
        realtimeChannel = null;
      }
      emitStatus("offline", "ยังไม่เข้าสู่ระบบ");
    }
  }

  async function init({ onStatus, onRemote }) {
    onStatusChange = onStatus || (() => {});
    onRemoteState = onRemote || (() => {});

    const sb = getClient();
    if (!sb) {
      emitStatus("offline", "โหมดออฟไลน์");
      return;
    }

    const { data } = await sb.auth.getSession();
    await handleSession(data?.session || null);

    sb.auth.onAuthStateChange((_event, session) => {
      handleSession(session);
    });
  }

  async function signIn(email, password) {
    const sb = getClient();
    if (!sb) throw new Error("ไม่สามารถเชื่อมต่อคลาวด์ได้ (กรุณาเช็กอินเทอร์เน็ต)");
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    await handleSession(data.session);
    return data.user;
  }

  async function signUp(email, password) {
    const sb = getClient();
    if (!sb) throw new Error("ไม่สามารถเชื่อมต่อคลาวด์ได้ (กรุณาเช็กอินเทอร์เน็ต)");
    const { data, error } = await sb.auth.signUp({ email, password });
    if (error) throw new Error(error.message);
    if (data.session) {
      await handleSession(data.session);
      return { user: data.user, needsEmailConfirm: false };
    }
    return { user: data.user, needsEmailConfirm: true };
  }

  async function signOut() {
    const sb = getClient();
    if (!sb) return;
    await sb.auth.signOut();
    await handleSession(null);
  }

  function getUser() {
    return currentUser;
  }

  return {
    init,
    signIn,
    signUp,
    signOut,
    getUser,
    pullFromCloud,
    schedulePush,
  };
})();
