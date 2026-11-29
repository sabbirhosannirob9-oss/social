<script lang="ts">
  import { signUp } from '../lib/auth';

  let {
    onSuccess,
    onSwitchToLogin
  }: {
    onSuccess?: () => void;
    onSwitchToLogin?: () => void;
  } = $props();

  const currentYear = new Date().getFullYear();

  let fullName = $state('');
  let username = $state('');
  let birthYear = $state<number>(currentYear - 20);
  let gender = $state('');
  let email = $state('');
  let password = $state('');
  let confirmPassword = $state('');
  let loading = $state(false);
  let errorMsg = $state('');
  let infoMsg = $state('');

  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    errorMsg = '';
    infoMsg = '';

    const cleanUsername = username.trim().toLowerCase();

    if (!fullName.trim()) {
      errorMsg = 'Please enter your full name.';
      return;
    }

    if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
      errorMsg = 'Username must be 3–20 characters (letters, numbers, or _).';
      return;
    }

    if (!birthYear || birthYear < 1920 || birthYear > currentYear - 13) {
      errorMsg = `Please enter a valid birth year (1920–${currentYear - 13}).`;
      return;
    }

    if (!email.trim()) {
      errorMsg = 'Please enter your email address.';
      return;
    }

    if (password.length < 6) {
      errorMsg = 'Password must be at least 6 characters.';
      return;
    }

    if (password !== confirmPassword) {
      errorMsg = 'Passwords do not match.';
      return;
    }

    loading = true;
    try {
      const result = await signUp({
        fullName,
        username: cleanUsername,
        birthYear: Number(birthYear),
        gender: gender || undefined,
        email,
        password
      });

      if (result.session) {
        onSuccess?.();
      } else {
        infoMsg = 'Account created! Please check your email to verify your account.';
      }
    } catch (err: any) {
      errorMsg = err?.message || 'Sign up failed. Please try again.';
    } finally {
      loading = false;
    }
  }
</script>

<section class="auth-page">
  <div class="auth-card">
    <div class="auth-header">
      <h1>Create account</h1>
      <p>Join Connect and start chatting</p>
    </div>

    {#if errorMsg}
      <div class="auth-alert error" role="alert">{errorMsg}</div>
    {/if}

    {#if infoMsg}
      <div class="auth-alert success" role="status">{infoMsg}</div>
    {/if}

    <form onsubmit={handleSubmit} class="auth-form" novalidate>
      <div class="field">
        <label for="signup-name">Full Name</label>
        <input
          id="signup-name"
          type="text"
          bind:value={fullName}
          placeholder="Your name"
          autocomplete="name"
          disabled={loading}
          required
        />
      </div>

      <div class="field">
        <label for="signup-username">Username</label>
        <input
          id="signup-username"
          type="text"
          bind:value={username}
          placeholder="username_123"
          autocomplete="username"
          disabled={loading}
          required
        />
      </div>

      <div class="row-2">
        <div class="field">
          <label for="signup-birthyear">Birth Year</label>
          <input
            id="signup-birthyear"
            type="number"
            min="1920"
            max={currentYear - 13}
            bind:value={birthYear}
            disabled={loading}
            required
          />
        </div>

        <div class="field">
          <label for="signup-gender">Gender (Optional)</label>
          <select id="signup-gender" bind:value={gender} disabled={loading}>
            <option value="">Prefer not to say</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="other">Other</option>
          </select>
        </div>
      </div>

      <div class="field">
        <label for="signup-email">Email</label>
        <input
          id="signup-email"
          type="email"
          bind:value={email}
          placeholder="you@example.com"
          autocomplete="email"
          disabled={loading}
          required
        />
      </div>

      <div class="field">
        <label for="signup-password">Password</label>
        <input
          id="signup-password"
          type="password"
          bind:value={password}
          placeholder="At least 6 characters"
          autocomplete="new-password"
          disabled={loading}
          required
        />
      </div>

      <div class="field">
        <label for="signup-confirm">Confirm Password</label>
        <input
          id="signup-confirm"
          type="password"
          bind:value={confirmPassword}
          placeholder="Re-enter password"
          autocomplete="new-password"
          disabled={loading}
          required
        />
      </div>

      <button type="submit" class="primary-btn" disabled={loading}>
        {loading ? 'Creating account...' : 'Create Account'}
      </button>
    </form>

    <p class="auth-footer">
      Already have an account?
      <button
        type="button"
        class="link-btn inline"
        onclick={() => onSwitchToLogin?.()}
        disabled={loading}
      >
        Sign in
      </button>
    </p>
  </div>
</section>

<style>
  .auth-page {
    min-height: 100dvh;
    display: grid;
    place-items: center;
    padding: 1.25rem;
    padding-top: calc(1.25rem + env(safe-area-inset-top));
    padding-bottom: calc(1.25rem + env(safe-area-inset-bottom));
    background: var(--bg-primary, #0f172a);
    color: var(--text-primary, #f8fafc);
  }

  .auth-card {
    width: 100%;
    max-width: 420px;
    background: var(--bg-secondary, #1e293b);
    border: 1px solid var(--border-color, rgba(255, 255, 255, 0.1));
    border-radius: 16px;
    padding: 1.5rem;
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .auth-header h1 {
    margin: 0 0 0.25rem;
    font-size: 1.5rem;
  }

  .auth-header p {
    margin: 0;
    color: var(--text-secondary, #94a3b8);
    font-size: 0.92rem;
  }

  .auth-form {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }

  .row-2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.75rem;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .field label {
    font-size: 0.85rem;
    font-weight: 500;
  }

  .field input,
  .field select {
    width: 100%;
    padding: 0.68rem 0.8rem;
    border-radius: 10px;
    border: 1px solid var(--border-color, rgba(255, 255, 255, 0.15));
    background: var(--bg-input, #0f172a);
    color: inherit;
    font-size: 0.92rem;
    box-sizing: border-box;
  }

  .primary-btn {
    width: 100%;
    padding: 0.78rem 1rem;
    border: none;
    border-radius: 10px;
    background: var(--accent, #3b82f6);
    color: #fff;
    font-size: 0.95rem;
    font-weight: 600;
    cursor: pointer;
    margin-top: 0.2rem;
  }

  .primary-btn:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }

  .link-btn {
    background: none;
    border: none;
    color: var(--accent, #60a5fa);
    cursor: pointer;
    padding: 0;
  }

  .link-btn.inline {
    font-size: inherit;
    font-weight: 600;
  }

  .auth-alert {
    padding: 0.7rem 0.85rem;
    border-radius: 10px;
    font-size: 0.875rem;
  }

  .auth-alert.error {
    background: rgba(239, 68, 68, 0.15);
    border: 1px solid rgba(239, 68, 68, 0.4);
    color: #fca5a5;
  }

  .auth-alert.success {
    background: rgba(34, 197, 94, 0.15);
    border: 1px solid rgba(34, 197, 94, 0.4);
    color: #86efac;
  }

  .auth-footer {
    margin: 0;
    text-align: center;
    font-size: 0.9rem;
    color: var(--text-secondary, #94a3b8);
  }
</style>