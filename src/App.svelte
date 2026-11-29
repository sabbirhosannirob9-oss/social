<script lang="ts">
  import { onMount } from 'svelte';

  import {
    signUp,
    signIn,
    resetPassword,
    getCurrentSession,
    onAuthStateChange,
    signOut
  } from './lib/auth';

  import { supabase } from './lib/supabase';

  import {
    startPresence,
    stopPresence,
    type OnlineUser
  } from './lib/presence';

  import {
    findMatches,
    type MatchUser
  } from './lib/matching';

  import { blockUser } from './lib/blocks';

  import type { TranslationLanguage } from './lib/translation';

  import Home from './pages/Home.svelte';
  import Discover from './pages/Discover.svelte';
  import Chat from './pages/Chat.svelte';
  import Profile from './pages/Profile.svelte';
  import Settings from './pages/Settings.svelte';
  import InstallPrompt from './components/InstallPrompt.svelte';

  type Screen =
    | 'onboarding'
    | 'welcome'
    | 'login'
    | 'signup'
    | 'forgot'
    | 'home'
    | 'discover'
    | 'chat'
    | 'profile'
    | 'settings';

  type Theme = 'light' | 'dark';
  type NoticeType = 'error' | 'success' | 'info';

  let screen = $state<Screen>('onboarding');
  let slide = $state(0);

  let dark = $state(false);
  let notice = $state('');
  let noticeType = $state<NoticeType>('info');

  let passwordVisible = $state(false);
  let acceptedTerms = $state(false);
  let loading = $state(false);

  let currentEmail = $state('');
  let currentUserId = $state('');
  let currentUsername = $state('');
  let currentGender = $state('');

  let loginEmail = $state('');
  let loginPassword = $state('');

  let fullName = $state('');
  let username = $state('');
  let birthYear = $state('');
  let gender = $state('');
  let signupEmail = $state('');
  let signupPassword = $state('');
  let confirmPassword = $state('');

  let forgotEmail = $state('');

  let onlineUsers = $state<OnlineUser[]>([]);
  let homeUsers = $state<MatchUser[]>([]);
  let activeChat = $state<MatchUser | null>(null);

  let targetLanguage = $state<TranslationLanguage>('en');

  let presenceCleanup: (() => void) | null = null;
  let presenceUserId = '';
  let sessionEpoch = 0;

  const theme = $derived<Theme>(dark ? 'dark' : 'light');

  const slides = [
    {
      eyebrow: 'A WORLD OF CONVERSATIONS',
      title: 'A World of Conversations.',
      description:
        'Even a small conversation can be the beginning of a meaningful connection. Meet people from different parts of the world.',
      symbol: '✦',
      visual: 'conversation'
    },
    {
      eyebrow: 'MEET BEYOND BORDERS',
      title: 'Meet Beyond Borders.',
      description:
        'Connect with new people through private text conversations, beyond borders, languages, and distance.',
      symbol: '◎',
      visual: 'world'
    },
    {
      eyebrow: 'YOUR SPACE, YOUR CHOICE',
      title: 'Your Space, Your Choice.',
      description:
        'Discover people based on your preferences. Enjoy meaningful conversations while keeping your privacy in mind.',
      symbol: '◇',
      visual: 'privacy'
    }
  ];

  onMount(() => {
    const completed = localStorage.getItem('welcome_completed');
    screen = completed ? 'welcome' : 'onboarding';

    dark = localStorage.getItem('app_theme') === 'dark';

    const savedLanguage = localStorage.getItem('target_language');
    if (savedLanguage) {
      targetLanguage = savedLanguage as TranslationLanguage;
    }

    applyTheme();

    const { data } = onAuthStateChange((event, session) => {
      if (session?.user) {
        window.setTimeout(() => {
          void activateSession(session.user.id, session.user.email || '');
        }, 0);
      } else if (event === 'SIGNED_OUT') {
        window.setTimeout(() => {
          void clearSession();
        }, 0);
      }
    });

    getCurrentSession()
      .then((session) => {
        if (session?.user) {
          void activateSession(session.user.id, session.user.email || '');
        }
      })
      .catch(() => {
        showNotice(
          'Unable to restore your session. Please sign in again.',
          'error'
        );
      });

    return () => {
      data?.subscription?.unsubscribe();
      cleanupPresence();
    };
  });

  function applyTheme() {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    }
  }

  function toggleTheme() {
    dark = !dark;
    localStorage.setItem('app_theme', dark ? 'dark' : 'light');
    applyTheme();
  }

  function changeTheme(value: Theme) {
    dark = value === 'dark';
    localStorage.setItem('app_theme', dark ? 'dark' : 'light');
    applyTheme();
  }

  function changeLanguage(value: TranslationLanguage) {
    targetLanguage = value;
    localStorage.setItem('target_language', value);
  }

  function showNotice(message: string, type: NoticeType = 'info') {
    notice = message;
    noticeType = type;
  }

  function clearNotice() {
    notice = '';
  }

  function cleanupPresence() {
    if (presenceCleanup) {
      presenceCleanup();
      presenceCleanup = null;
    }
    presenceUserId = '';
  }

  async function activateSession(userId: string, email: string) {
    const currentEpoch = ++sessionEpoch;

    currentUserId = userId;
    currentEmail = email;
    screen = 'home';
    notice = '';

    if (presenceUserId === userId && presenceCleanup) {
      return;
    }

    cleanupPresence();
    presenceUserId = userId;

    try {
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('username, gender')
        .eq('id', userId)
        .maybeSingle();

      if (error) throw error;
      if (currentEpoch !== sessionEpoch) return;

      currentUsername = profile?.username || 'Member';
      currentGender = profile?.gender || '';

      const cleanup = await startPresence(
        currentUsername,
        currentGender,
        (users) => {
          if (currentEpoch !== sessionEpoch) return;
          onlineUsers = users;
          void refreshHomeUsers(currentEpoch);
        }
      );

      if (currentEpoch !== sessionEpoch) {
        cleanup();
        return;
      }

      presenceCleanup = cleanup;
    } catch (error) {
      if (currentEpoch !== sessionEpoch) return;
      console.error('Presence initialization failed:', error);
      showNotice(
        'You are signed in, but online status could not be started.',
        'error'
      );
    }
  }

  async function clearSession() {
    sessionEpoch += 1;
    cleanupPresence();
    await stopPresence();

    currentUserId = '';
    currentEmail = '';
    currentUsername = '';
    currentGender = '';

    onlineUsers = [];
    homeUsers = [];
    activeChat = null;

    screen = 'welcome';
    notice = '';
  }

  async function refreshHomeUsers(expectedEpoch = sessionEpoch) {
    if (!currentUserId || !onlineUsers.length) {
      if (expectedEpoch === sessionEpoch) {
        homeUsers = [];
      }
      return;
    }

    try {
      const matches = await findMatches(onlineUsers, 'all');
      if (expectedEpoch === sessionEpoch) {
        homeUsers = matches;
      }
    } catch (error) {
      console.error('Could not refresh online users:', error);
    }
  }

  function navigate(tab: string) {
    clearNotice();

    if (tab === 'home' || tab === 'chats') {
      screen = 'home';
      return;
    }

    if (tab === 'discover') {
      screen = 'discover';
      return;
    }

    if (tab === 'profile') {
      screen = 'profile';
      return;
    }

    if (tab === 'settings') {
      screen = 'settings';
    }
  }

  function openChat(user: MatchUser) {
    activeChat = user;
    clearNotice();
    screen = 'chat';
  }

  async function handleBlock(user: MatchUser) {
    try {
      await blockUser(user.user_id);
      showNotice('User blocked successfully.', 'success');

      if (activeChat?.user_id === user.user_id) {
        activeChat = null;
        screen = 'discover';
      }

      await refreshHomeUsers();
    } catch (error) {
      showNotice(getErrorMessage(error), 'error');
    }
  }

  function handleChatBlocked() {
    activeChat = null;
    screen = 'discover';
    void refreshHomeUsers();
  }

  function finishOnboarding() {
    localStorage.setItem('welcome_completed', 'true');
    screen = 'welcome';
    slide = 0;
  }

  function nextSlide() {
    if (slide < slides.length - 1) {
      slide += 1;
    } else {
      finishOnboarding();
    }
  }

  function showLogin() {
    clearNotice();
    passwordVisible = false;
    screen = 'login';
  }

  function showSignup() {
    clearNotice();
    screen = 'signup';
  }

  function showForgot() {
    clearNotice();
    forgotEmail = loginEmail;
    screen = 'forgot';
  }

  function getErrorMessage(error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    const lower = message.toLowerCase();

    if (lower.includes('invalid login credentials')) {
      return 'Incorrect email address or password.';
    }

    if (lower.includes('email not confirmed')) {
      return 'Please verify your email address before signing in.';
    }

    if (lower.includes('already registered')) {
      return 'An account with this email address already exists.';
    }

    if (lower.includes('password should be')) {
      return 'Your password does not meet the security requirements.';
    }

    if (lower.includes('duplicate key')) {
      return 'This username is already in use. Please choose another one.';
    }

    if (lower.includes('username')) {
      return 'This username could not be registered. Please try another one.';
    }

    if (lower.includes('network')) {
      return 'Network connection failed. Please try again.';
    }

    return message || 'Something went wrong. Please try again.';
  }

  async function submitLogin(event: SubmitEvent) {
    event.preventDefault();
    if (loading) return;

    const cleanEmail = loginEmail.trim();
    if (!cleanEmail || !loginPassword) {
      showNotice('Please enter your email address and password.', 'error');
      return;
    }

    loading = true;
    clearNotice();

    try {
      const result = await signIn(cleanEmail, loginPassword);

      if (result.user) {
        await activateSession(result.user.id, result.user.email || cleanEmail);
      }
    } catch (error) {
      showNotice(getErrorMessage(error), 'error');
    } finally {
      loading = false;
    }
  }

  async function submitSignup(event: SubmitEvent) {
    event.preventDefault();
    if (loading) return;

    const cleanName = fullName.trim();
    const cleanUsername = username.trim().toLowerCase();
    const cleanEmail = signupEmail.trim();
    const year = Number(birthYear);
    const currentYear = new Date().getFullYear();

    if (
      !cleanName ||
      !cleanUsername ||
      !cleanEmail ||
      !signupPassword ||
      !confirmPassword ||
      !birthYear
    ) {
      showNotice('Please complete all required fields.', 'error');
      return;
    }

    if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
      showNotice(
        'Username must be 3–20 characters and use only English letters, numbers, and underscores.',
        'error'
      );
      return;
    }

    if (!Number.isInteger(year) || year < 1900 || year > currentYear - 18) {
      showNotice(
        'You must be at least 18 years old and enter a valid birth year.',
        'error'
      );
      return;
    }

    if (signupPassword.length < 8) {
      showNotice('Password must be at least 8 characters long.', 'error');
      return;
    }

    if (signupPassword !== confirmPassword) {
      showNotice('Your passwords do not match.', 'error');
      return;
    }

    if (!acceptedTerms) {
      showNotice(
        'Please accept the Terms of Service and Privacy Policy.',
        'error'
      );
      return;
    }

    loading = true;
    clearNotice();

    try {
      const result = await signUp({
        fullName: cleanName,
        username: cleanUsername,
        birthYear: year,
        gender: gender || undefined,
        email: cleanEmail,
        password: signupPassword
      });

      if (result.session && result.user) {
        await activateSession(result.user.id, result.user.email || cleanEmail);
      } else {
        loginEmail = cleanEmail;
        loginPassword = '';
        screen = 'login';

        showNotice(
          'Your account has been created. Please check your email and confirm your address before signing in.',
          'success'
        );
      }
    } catch (error) {
      showNotice(getErrorMessage(error), 'error');
    } finally {
      loading = false;
    }
  }

  async function submitForgot(event: SubmitEvent) {
    event.preventDefault();
    if (loading) return;

    const cleanEmail = forgotEmail.trim();
    if (!cleanEmail) {
      showNotice('Please enter your email address.', 'error');
      return;
    }

    loading = true;
    clearNotice();

    try {
      await resetPassword(cleanEmail);
      showNotice(
        'If an account exists for this email, a password recovery link will be sent. Please check your inbox.',
        'success'
      );
    } catch (error) {
      showNotice(getErrorMessage(error), 'error');
    } finally {
      loading = false;
    }
  }

  async function handleSignOut() {
    if (loading) return;

    loading = true;
    clearNotice();

    try {
      await signOut();
      await clearSession();
    } catch (error) {
      showNotice(getErrorMessage(error), 'error');
    } finally {
      loading = false;
    }
  }
</script>

<svelte:head>
  <title>Connect. — Meet Beyond Boundaries</title>
  <meta
    name="description"
    content="A simple and meaningful way to connect with people around the world."
  />
  <meta name="theme-color" content={dark ? '#080d18' : '#f7f8fc'} />
</svelte:head>

<div class:dark class="app-shell">
  {#if screen === 'onboarding'}
    <main class="auth-page onboarding-page">
      <div class="brand">
        <span class="brand-mark">C.</span>
        <span>Connect.</span>
      </div>

      <div class="onboarding-visual">
        <div class="orbit orbit-one"></div>
        <div class="orbit orbit-two"></div>
        <div class="visual-core">
          {slides[slide].symbol}
        </div>

        <div class="floating-card card-one">Hello there</div>
        <div class="floating-card card-two">A new connection</div>
        <div class="floating-card card-three">✦</div>
      </div>

      <div class="onboarding-copy">
        <span class="eyebrow">{slides[slide].eyebrow}</span>
        <h1>{slides[slide].title}</h1>
        <p>{slides[slide].description}</p>
      </div>

      <div class="onboarding-bottom">
        <div class="slide-dots">
          {#each slides as item, index}
            <button
              type="button"
              class:active={slide === index}
              aria-label={`Go to slide ${index + 1}`}
              onclick={() => (slide = index)}
            ></button>
          {/each}
        </div>

        <button type="button" class="primary-button" onclick={nextSlide}>
          {slide === slides.length - 1 ? 'Get started' : 'Continue'}
          <span>→</span>
        </button>

        <button type="button" class="text-button" onclick={finishOnboarding}>
          Skip introduction
        </button>
      </div>
    </main>

  {:else if screen === 'welcome'}
    <main class="auth-page welcome-page">
      <div class="welcome-top">
        <div class="brand">
          <span class="brand-mark">C.</span>
          <span>Connect.</span>
        </div>

        <button type="button" class="theme-button" onclick={toggleTheme}>
          {dark ? '☀' : '☾'}
        </button>
      </div>

      <div class="welcome-content">
        <div class="welcome-art">
          <div class="welcome-circle circle-a"></div>
          <div class="welcome-circle circle-b"></div>
          <div class="welcome-symbol">C.</div>
          <span class="art-star star-a">✦</span>
          <span class="art-star star-b">✧</span>
          <span class="art-dot dot-a"></span>
          <span class="art-dot dot-b"></span>
        </div>

        <span class="eyebrow">MEANINGFUL CONNECTIONS</span>
        <h1>Every connection begins with a conversation.</h1>
        <p>
          Meet people around the world. Share thoughts.
          Discover perspectives. One conversation at a time.
        </p>

        <div class="welcome-actions">
          <button type="button" class="primary-button" onclick={showSignup}>
            Create an account
            <span>→</span>
          </button>

          <button type="button" class="secondary-button" onclick={showLogin}>
            I already have an account
          </button>
        </div>

        <div class="install-area">
          <InstallPrompt />
        </div>
      </div>

      <p class="welcome-footer">
        A quieter space for meaningful conversations.
      </p>
    </main>

  {:else if screen === 'login'}
    <main class="auth-page form-page">
      <div class="form-top">
        <button type="button" class="back-button" onclick={() => (screen = 'welcome')}>
          ←
        </button>

        <div class="brand">
          <span class="brand-mark">C.</span>
          <span>Connect.</span>
        </div>

        <button type="button" class="theme-button" onclick={toggleTheme}>
          {dark ? '☀' : '☾'}
        </button>
      </div>

      <section class="auth-card">
        <span class="eyebrow">WELCOME BACK</span>
        <h1>Good to see you.</h1>
        <p class="form-description">
          Sign in to continue your conversations.
        </p>

        {#if notice}
          <div class:success={noticeType === 'success'} class="notice" role="alert">
            {notice}
          </div>
        {/if}

        <form onsubmit={submitLogin}>
          <label for="login-email">Email address</label>
          <input
            id="login-email"
            type="email"
            bind:value={loginEmail}
            placeholder="you@example.com"
            autocomplete="email"
            required
          />

          <label for="login-password">Password</label>
          <div class="password-field">
            <input
              id="login-password"
              type={passwordVisible ? 'text' : 'password'}
              bind:value={loginPassword}
              placeholder="Enter your password"
              autocomplete="current-password"
              required
            />

            <button
              type="button"
              onclick={() => (passwordVisible = !passwordVisible)}
            >
              {passwordVisible ? 'Hide' : 'Show'}
            </button>
          </div>

          <div class="forgot-line">
            <button type="button" class="inline-link" onclick={showForgot}>
              Forgot password?
            </button>
          </div>

          <button type="submit" class="primary-button submit-button" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign in'}
            {#if !loading}<span>→</span>{/if}
          </button>
        </form>

        <div class="form-switch">
          Don't have an account?
          <button type="button" class="inline-link" onclick={showSignup}>
            Create one
          </button>
        </div>
      </section>

      <p class="auth-legal">
        By continuing, you agree to use Connect. respectfully.
      </p>
    </main>

  {:else if screen === 'signup'}
    <main class="auth-page form-page">
      <div class="form-top">
        <button type="button" class="back-button" onclick={() => (screen = 'welcome')}>
          ←
        </button>

        <div class="brand">
          <span class="brand-mark">C.</span>
          <span>Connect.</span>
        </div>

        <button type="button" class="theme-button" onclick={toggleTheme}>
          {dark ? '☀' : '☾'}
        </button>
      </div>

      <section class="auth-card signup-card">
        <span class="eyebrow">YOUR JOURNEY STARTS HERE</span>
        <h1>Create your account.</h1>
        <p class="form-description">
          A few details to get your conversations started.
        </p>

        {#if notice}
          <div class:success={noticeType === 'success'} class="notice" role="alert">
            {notice}
          </div>
        {/if}

        <form onsubmit={submitSignup}>
          <label for="signup-name">Full name</label>
          <input
            id="signup-name"
            type="text"
            bind:value={fullName}
            placeholder="Your full name"
            maxlength="60"
            autocomplete="name"
            required
          />

          <label for="signup-username">Username</label>
          <div class="username-field">
            <span>@</span>
            <input
              id="signup-username"
              type="text"
              bind:value={username}
              placeholder="your_username"
              maxlength="20"
              autocomplete="username"
              required
            />
          </div>

          <div class="form-grid">
            <div>
              <label for="signup-birth">Birth year</label>
              <input
                id="signup-birth"
                type="number"
                bind:value={birthYear}
                placeholder="2000"
                min="1900"
                max={new Date().getFullYear() - 18}
                required
              />
            </div>

            <div>
              <label for="signup-gender">Gender</label>
              <select id="signup-gender" bind:value={gender}>
                <option value="">Choose</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <label for="signup-email">Email address</label>
          <input
            id="signup-email"
            type="email"
            bind:value={signupEmail}
            placeholder="you@example.com"
            autocomplete="email"
            required
          />

          <label for="signup-password">Password</label>
          <input
            id="signup-password"
            type="password"
            bind:value={signupPassword}
            placeholder="At least 8 characters"
            minlength="8"
            autocomplete="new-password"
            required
          />

          <label for="confirm-password">Confirm password</label>
          <input
            id="confirm-password"
            type="password"
            bind:value={confirmPassword}
            placeholder="Enter your password again"
            autocomplete="new-password"
            required
          />

          <label class="terms-row">
            <input type="checkbox" bind:checked={acceptedTerms} />
            <span>
              I agree to the Terms of Service and Privacy Policy.
            </span>
          </label>

          <button type="submit" class="primary-button submit-button" disabled={loading}>
            {loading ? 'Creating account...' : 'Create account'}
            {#if !loading}<span>→</span>{/if}
          </button>
        </form>

        <div class="form-switch">
          Already have an account?
          <button type="button" class="inline-link" onclick={showLogin}>
            Sign in
          </button>
        </div>
      </section>
    </main>

  {:else if screen === 'forgot'}
    <main class="auth-page form-page">
      <div class="form-top">
        <button type="button" class="back-button" onclick={showLogin}>
          ←
        </button>

        <div class="brand">
          <span class="brand-mark">C.</span>
          <span>Connect.</span>
        </div>

        <button type="button" class="theme-button" onclick={toggleTheme}>
          {dark ? '☀' : '☾'}
        </button>
      </div>

      <section class="auth-card">
        <span class="eyebrow">ACCOUNT RECOVERY</span>
        <h1>Reset your password.</h1>
        <p class="form-description">
          Enter your email address and we'll send a recovery link if an account exists.
        </p>

        {#if notice}
          <div class:success={noticeType === 'success'} class="notice" role="status">
            {notice}
          </div>
        {/if}

        <form onsubmit={submitForgot}>
          <label for="forgot-email">Email address</label>
          <input
            id="forgot-email"
            type="email"
            bind:value={forgotEmail}
            placeholder="you@example.com"
            autocomplete="email"
            required
          />

          <button type="submit" class="primary-button submit-button" disabled={loading}>
            {loading ? 'Sending...' : 'Send recovery link'}
            {#if !loading}<span>→</span>{/if}
          </button>
        </form>

        <div class="form-switch">
          Remember your password?
          <button type="button" class="inline-link" onclick={showLogin}>
            Sign in
          </button>
        </div>
      </section>
    </main>

  {:else if screen === 'home'}
    <Home
      users={homeUsers}
      theme={theme}
      onRefresh={refreshHomeUsers}
      onChat={openChat}
      onBlock={handleBlock}
      onNavigate={navigate}
      onToggleTheme={toggleTheme}
    />

  {:else if screen === 'discover'}
    <Discover
      onlineUsers={onlineUsers}
      theme={theme}
      onChat={openChat}
      onBlock={handleBlock}
      onNavigate={navigate}
      onToggleTheme={toggleTheme}
    />

  {:else if screen === 'chat' && activeChat}
    <Chat
      peerId={activeChat.user_id}
      username={activeChat.username}
      fullName={activeChat.full_name}
      online={onlineUsers.some(
        (user) => user.user_id === activeChat?.user_id
      )}
      theme={theme}
      targetLanguage={targetLanguage}
      onBack={() => (screen = 'discover')}
      onBlocked={handleChatBlocked}
      onToggleTheme={toggleTheme}
    />

  {:else if screen === 'profile'}
    <Profile
      theme={theme}
      onNavigate={navigate}
      onToggleTheme={toggleTheme}
      onSignOut={handleSignOut}
    />

  {:else if screen === 'settings'}
    <Settings
      theme={theme}
      targetLanguage={targetLanguage}
      onToggleTheme={toggleTheme}
      onThemeChange={changeTheme}
      onLanguageChange={changeLanguage}
      onNavigate={navigate}
      onSignOut={handleSignOut}
    />
  {/if}

  {#if notice && (
    screen === 'home' ||
    screen === 'discover' ||
    screen === 'chat' ||
    screen === 'profile' ||
    screen === 'settings'
  )}
    <div class:success={noticeType === 'success'} class="global-notice" role="status">
      <span>{notice}</span>
      <button type="button" onclick={clearNotice} aria-label="Dismiss">×</button>
    </div>
  {/if}
</div>

<style>
  :global(*) {
    box-sizing: border-box;
  }

  :global(html) {
    min-height: 100%;
    background: #f7f8fc;
  }

  :global(body) {
    margin: 0;
    min-width: 320px;
    min-height: 100vh;
    font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    -webkit-font-smoothing: antialiased;
  }

  :global(button),
  :global(input),
  :global(select) {
    font: inherit;
  }

  .app-shell {
    --background: #f7f8fc;
    --surface: #ffffff;
    --surface-muted: #f0f2f7;
    --border: #e7e9f0;
    --text: #171b2b;
    --muted: #858b9b;
    --accent: #5969d8;
    --accent-soft: #edf0ff;
    --success: #20a779;
    --success-soft: #e8f8f1;
    --danger: #df5268;
    --danger-soft: #fff0f2;

    min-height: 100vh;
    background: var(--background);
    color: var(--text);
    transition: background 0.2s ease, color 0.2s ease;
  }

  .app-shell.dark {
    --background: #080d18;
    --surface: #111827;
    --surface-muted: #1a2333;
    --border: #263144;
    --text: #edf0f7;
    --muted: #929caf;
    --accent: #8794ff;
    --accent-soft: #20294c;
    --success: #54c99c;
    --success-soft: #17392f;
    --danger: #ff788d;
    --danger-soft: #3b202a;
  }

  .auth-page {
    width: 100%;
    min-height: 100vh;
    padding: 25px 22px;
    display: flex;
    flex-direction: column;
    background: var(--background);
    color: var(--text);
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 9px;
    font-size: 16px;
    font-weight: 850;
    letter-spacing: -0.5px;
  }

  .brand-mark {
    width: 31px;
    height: 31px;
    display: grid;
    place-items: center;
    border-radius: 10px;
    background: var(--accent);
    color: white;
    font-size: 16px;
    font-weight: 900;
  }

  .theme-button,
  .back-button {
    width: 36px;
    height: 36px;
    display: grid;
    place-items: center;
    border: 1px solid var(--border);
    border-radius: 11px;
    background: var(--surface);
    color: var(--text);
    font-size: 17px;
    cursor: pointer;
  }

  .welcome-top,
  .form-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .form-top {
    gap: 12px;
  }

  .form-top .brand {
    margin-right: auto;
  }

  .back-button {
    font-size: 19px;
  }

  .eyebrow {
    color: var(--accent);
    font-size: 9px;
    font-weight: 850;
    letter-spacing: 1.7px;
  }

  .primary-button,
  .secondary-button {
    width: 100%;
    min-height: 49px;
    padding: 0 17px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    border: 0;
    border-radius: 13px;
    font-size: 12px;
    font-weight: 800;
    cursor: pointer;
  }

  .primary-button {
    background: var(--accent);
    color: white;
    box-shadow: 0 8px 20px #5969d826;
  }

  .primary-button span {
    font-size: 17px;
  }

  .primary-button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .secondary-button {
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
  }

  .text-button,
  .inline-link {
    border: 0;
    background: transparent;
    color: var(--accent);
    font-size: 11px;
    font-weight: 750;
    cursor: pointer;
  }

  .onboarding-page {
    max-width: 520px;
    margin: 0 auto;
  }

  .onboarding-visual {
    position: relative;
    height: 290px;
    margin: 25px 0 10px;
    display: grid;
    place-items: center;
    overflow: hidden;
  }

  .orbit {
    position: absolute;
    width: 225px;
    height: 225px;
    border: 1px solid var(--border);
    border-radius: 50%;
  }

  .orbit-two {
    width: 175px;
    height: 175px;
    border-style: dashed;
    opacity: 0.8;
  }

  .visual-core {
    width: 104px;
    height: 104px;
    display: grid;
    place-items: center;
    border: 1px solid var(--border);
    border-radius: 32px;
    background: var(--surface);
    color: var(--accent);
    font-size: 43px;
    font-weight: 900;
    box-shadow: 0 20px 55px #00000012;
  }

  .floating-card {
    position: absolute;
    padding: 11px 14px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface);
    color: var(--text);
    font-size: 10px;
    font-weight: 750;
    box-shadow: 0 10px 30px #0000000b;
  }

  .card-one {
    top: 45px;
    left: 5%;
  }

  .card-two {
    right: 1%;
    bottom: 48px;
  }

  .card-three {
    top: 45px;
    right: 10%;
    color: var(--accent);
    font-size: 17px;
  }

  .onboarding-copy {
    margin-top: 12px;
  }

  .onboarding-copy h1 {
    max-width: 390px;
    margin: 11px 0;
    font-size: clamp(27px, 7vw, 37px);
    line-height: 1.15;
    letter-spacing: -1.5px;
  }

  .onboarding-copy p,
  .welcome-content > p {
    color: var(--muted);
    font-size: 12px;
    line-height: 1.8;
  }

  .onboarding-bottom {
    margin-top: auto;
    padding-top: 25px;
  }

  .slide-dots {
    margin-bottom: 20px;
    display: flex;
    justify-content: center;
    gap: 7px;
  }

  .slide-dots button {
    width: 7px;
    height: 7px;
    padding: 0;
    border: 0;
    border-radius: 10px;
    background: var(--border);
  }

  .slide-dots button.active {
    width: 23px;
    background: var(--accent);
  }

  .onboarding-bottom .text-button {
    width: 100%;
    margin-top: 15px;
  }

  .welcome-page {
    max-width: 560px;
    margin: 0 auto;
  }

  .welcome-content {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding-bottom: 15px;
  }

  .welcome-art {
    position: relative;
    height: 260px;
    margin: 0 0 22px;
    display: grid;
    place-items: center;
  }

  .welcome-circle {
    position: absolute;
    width: 210px;
    height: 210px;
    border: 1px solid var(--border);
    border-radius: 50%;
  }

  .circle-b {
    width: 155px;
    height: 155px;
    border-style: dashed;
  }

  .welcome-symbol {
    width: 92px;
    height: 92px;
    display: grid;
    place-items: center;
    border-radius: 29px;
    background: var(--accent);
    color: white;
    font-size: 39px;
    font-weight: 900;
    box-shadow: 0 20px 50px #5969d83b;
  }

  .art-star {
    position: absolute;
    color: var(--accent);
    font-size: 22px;
  }

  .star-a {
    top: 30px;
    left: 20%;
  }

  .star-b {
    right: 17%;
    bottom: 38px;
  }

  .art-dot {
    position: absolute;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--accent);
    opacity: 0.55;
  }

  .dot-a {
    right: 20%;
    top: 35px;
  }

  .dot-b {
    left: 17%;
    bottom: 48px;
  }

  .welcome-content h1 {
    max-width: 440px;
    margin: 12px 0;
    font-size: clamp(30px, 8vw, 43px);
    line-height: 1.12;
    letter-spacing: -1.8px;
  }

  .welcome-actions {
    margin-top: 25px;
    display: grid;
    gap: 11px;
  }

  .install-area {
    width: 100%;
    margin-top: 20px;
  }

  .welcome-footer,
  .auth-legal {
    color: var(--muted);
    font-size: 9px;
    text-align: center;
  }

  .form-page {
    max-width: 560px;
    margin: 0 auto;
  }

  .auth-card {
    width: 100%;
    margin: auto 0;
    padding: 35px 0;
  }

  .auth-card h1 {
    margin: 10px 0 7px;
    font-size: 29px;
    letter-spacing: -1.2px;
  }

  .form-description {
    margin: 0 0 24px;
    color: var(--muted);
    font-size: 11px;
    line-height: 1.7;
  }

  .auth-card form {
    display: flex;
    flex-direction: column;
    gap: 9px;
  }

  .auth-card label {
    margin-top: 7px;
    font-size: 10px;
    font-weight: 750;
  }

  .auth-card input,
  .auth-card select {
    width: 100%;
    min-height: 45px;
    padding: 0 12px;
    border: 1px solid var(--border);
    border-radius: 10px;
    outline: none;
    background: var(--surface);
    color: var(--text);
    font-size: 11px;
  }

  .auth-card input:focus,
  .auth-card select:focus {
    border-color: var(--accent);
  }

  .password-field,
  .username-field {
    display: flex;
    align-items: center;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
  }

  .password-field input,
  .username-field input {
    border: 0;
    background: transparent;
  }

  .password-field button {
    flex-shrink: 0;
    margin-right: 10px;
    border: 0;
    background: transparent;
    color: var(--accent);
    font-size: 10px;
    font-weight: 750;
  }

  .username-field span {
    padding-left: 12px;
    color: var(--muted);
    font-size: 12px;
  }

  .form-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }

  .form-grid > div {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 9px;
  }

  .forgot-line {
    display: flex;
    justify-content: flex-end;
    margin: 1px 0 7px;
  }

  .submit-button {
    margin-top: 12px;
  }

  .form-switch {
    margin-top: 23px;
    color: var(--muted);
    font-size: 10px;
    text-align: center;
  }

  .terms-row {
    display: flex;
    align-items: flex-start;
    gap: 9px;
    color: var(--muted);
    line-height: 1.6;
  }

  .terms-row input {
    width: 15px;
    min-height: 15px;
    height: 15px;
    flex-shrink: 0;
    margin: 1px 0 0;
    accent-color: var(--accent);
  }

  .signup-card {
    padding-top: 25px;
    padding-bottom: 25px;
  }

  .notice,
  .global-notice {
    margin: 12px 0;
    padding: 11px 13px;
    border-radius: 10px;
    background: var(--danger-soft);
    color: var(--danger);
    font-size: 10px;
    line-height: 1.6;
    overflow-wrap: anywhere;
  }

  .notice.success,
  .global-notice.success {
    background: var(--success-soft);
    color: var(--success);
  }

  .global-notice {
    position: fixed;
    z-index: 100;
    right: 14px;
    bottom: 88px;
    left: 14px;
    max-width: 520px;
    margin: 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    box-shadow: 0 8px 30px #00000015;
  }

  .global-notice button {
    border: 0;
    background: transparent;
    color: inherit;
    font-size: 18px;
  }

  @media (min-width: 600px) {
    .auth-page {
      padding: 30px 34px;
    }

    .auth-card {
      padding-top: 45px;
      padding-bottom: 45px;
    }
  }

  @media (max-height: 700px) {
    .onboarding-visual {
      height: 220px;
    }

    .welcome-art {
      height: 190px;
    }

    .welcome-circle {
      width: 170px;
      height: 170px;
    }

    .circle-b {
      width: 125px;
      height: 125px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .app-shell {
      transition: none;
    }
  }
</style>


 