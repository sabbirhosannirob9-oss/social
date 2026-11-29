
<script lang="ts">
  import { onMount } from 'svelte';

  import Header from '../components/Header.svelte';
  import BottomNav from '../components/BottomNav.svelte';
  import Modal from '../components/Modal.svelte';

  import { supabase } from '../lib/supabase';

  interface Props {
    theme?: 'light' | 'dark';
    onNavigate?: (tab: string) => void;
    onToggleTheme?: () => void;
    onSignOut?: () => void | Promise<void>;
  }

  interface UserProfile {
    id: string;
    username: string;
    full_name: string;
    birth_year: number | null;
    gender: string | null;
    created_at?: string;
  }

  let {
    theme = 'light',
    onNavigate,
    onToggleTheme,
    onSignOut
  }: Props = $props();

  let profile = $state<UserProfile | null>(null);
  let email = $state('');

  let fullName = $state('');
  let username = $state('');
  let gender = $state('');
  let birthYear = $state('');

  let loading = $state(true);
  let saving = $state(false);
  let editing = $state(false);

  let error = $state('');
  let success = $state('');

  let showSignOutModal = $state(false);

  onMount(() => {
    let active = true;

    async function loadProfile() {
      loading = true;
      error = '';

      try {
        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (authError || !authData.user) {
          throw new Error('Please sign in again.');
        }

        const user = authData.user;

        const { data, error: profileError } =
          await supabase
            .from('profiles')
            .select('id, username, full_name, birth_year, gender, created_at')
            .eq('id', user.id)
            .single();

        if (profileError) throw profileError;

        if (!active) return;

        profile = data as UserProfile;
        email = user.email || '';

        fullName = profile.full_name || '';
        username = profile.username || '';
        gender = profile.gender || '';
        birthYear = profile.birth_year
          ? String(profile.birth_year)
          : '';
      } catch (err) {
        if (!active) return;

        error = err instanceof Error
          ? err.message
          : 'Could not load your profile.';
      } finally {
        if (active) loading = false;
      }
    }

    void loadProfile();

    return () => {
      active = false;
    };
  });

  function startEditing() {
    if (!profile) return;

    fullName = profile.full_name || '';
    username = profile.username || '';
    gender = profile.gender || '';
    birthYear = profile.birth_year
      ? String(profile.birth_year)
      : '';

    error = '';
    success = '';
    editing = true;
  }

  function cancelEditing() {
    if (!profile) return;

    fullName = profile.full_name || '';
    username = profile.username || '';
    gender = profile.gender || '';
    birthYear = profile.birth_year
      ? String(profile.birth_year)
      : '';

    editing = false;
    error = '';
  }

  async function saveProfile() {
    if (saving || !profile) return;

    const cleanName = fullName.trim();
    const cleanUsername = username.trim().toLowerCase();

    if (cleanName.length < 2 || cleanName.length > 60) {
      error = 'Name must be between 2 and 60 characters.';
      return;
    }

    if (!/^[a-zA-Z0-9_]{3,20}$/.test(cleanUsername)) {
      error = 'Username must be 3–20 characters and use only letters, numbers or underscores.';
      return;
    }

    let parsedBirthYear: number | null = null;

    if (birthYear.trim()) {
      parsedBirthYear = Number(birthYear);

      const currentYear = new Date().getFullYear();

      if (
        !Number.isInteger(parsedBirthYear) ||
        parsedBirthYear < 1900 ||
        parsedBirthYear > currentYear - 18
      ) {
        error = 'You must be at least 18 years old and enter a valid birth year.';
        return;
      }
    }

    if (!['', 'male', 'female', 'other'].includes(gender)) {
      error = 'Please select a valid gender.';
      return;
    }

    saving = true;
    error = '';
    success = '';

    try {
      const { data, error: updateError } =
        await supabase
          .from('profiles')
          .update({
            full_name: cleanName,
            username: cleanUsername,
            birth_year: parsedBirthYear,
            gender: gender || null
          })
          .eq('id', profile.id)
          .select('id, username, full_name, birth_year, gender, created_at')
          .single();

      if (updateError) throw updateError;

      profile = data as UserProfile;

      fullName = profile.full_name;
      username = profile.username;
      gender = profile.gender || '';
      birthYear = profile.birth_year
        ? String(profile.birth_year)
        : '';

      editing = false;
      success = 'Profile updated successfully.';
    } catch (err) {
      error = err instanceof Error
        ? err.message
        : 'Could not update your profile.';
    } finally {
      saving = false;
    }
  }

  async function handleSignOut() {
    try {
      if (onSignOut) {
        await onSignOut();
      } else {
        const { error: signOutError } =
          await supabase.auth.signOut();

        if (signOutError) throw signOutError;
      }

      showSignOutModal = false;
    } catch (err) {
      error = err instanceof Error
        ? err.message
        : 'Could not sign out.';
    }
  }

  const memberSince = $derived(
    profile?.created_at
      ? new Date(profile.created_at).toLocaleDateString(
          'en',
          { month: 'long', year: 'numeric' }
        )
      : 'Connect member'
  );
</script>

<svelte:head>
  <title>My Profile — Connect.</title>
  <meta
    name="description"
    content="Manage your Connect profile and account information."
  />
</svelte:head>

<div class="profile-page">

  <Header
    title="My Profile"
    subtitle="Your Connect identity"
    {theme}
    {onToggleTheme}
  />

  <main class="profile-content">

    <section class="profile-intro">
      <span class="eyebrow">YOUR IDENTITY</span>
      <h1>Your profile.</h1>
      <p>Manage the information people see about you.</p>
    </section>

    {#if error}
      <div class="notice error-notice" role="alert">
        {error}
      </div>
    {/if}

    {#if success}
      <div class="notice success-notice" role="status">
        {success}
      </div>
    {/if}

    {#if loading}
      <div class="loading-card">
        <span></span>
        Loading your profile...
      </div>

    {:else if profile}

      <!-- Profile identity -->
      <section class="identity-card">
        <div class="avatar">
          {profile.full_name.charAt(0).toUpperCase() || 'U'}
        </div>

        <div class="identity-details">
          <h2>{profile.full_name}</h2>
          <span>@{profile.username}</span>
          <div class="member-label">
            <span></span>
            Connect member
          </div>
        </div>
      </section>

      <!-- Profile details -->
      <section class="profile-section">

        <div class="section-heading">
          <div>
            <h2>Personal information</h2>
            <p>Your basic profile details.</p>
          </div>

          {#if !editing}
            <button
              type="button"
              class="edit-button"
              onclick={startEditing}
            >
              <svg viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 20H21M16.5 3.5A2.12 2.12 0 0 1 19.5 6.5L8 18L4 19L5 15L16.5 3.5Z"
                  stroke="currentColor"
                  stroke-width="1.6"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
              Edit
            </button>
          {/if}
        </div>

        {#if editing}
          <div class="edit-form">

            <label for="profile-name">Full name</label>
            <input
              id="profile-name"
              type="text"
              bind:value={fullName}
              maxlength="60"
              placeholder="Your full name"
            />

            <label for="profile-username">Username</label>
            <div class="username-input">
              <span>@</span>
              <input
                id="profile-username"
                type="text"
                bind:value={username}
                maxlength="20"
                placeholder="username"
              />
            </div>

            <label for="profile-gender">Gender</label>
            <select id="profile-gender" bind:value={gender}>
              <option value="">Prefer not to say</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>

            <label for="profile-birth-year">Birth year</label>
            <input
              id="profile-birth-year"
              type="number"
              bind:value={birthYear}
              placeholder="e.g. 2000"
            />

            <div class="form-actions">
              <button
                type="button"
                class="cancel-button"
                onclick={cancelEditing}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="button"
                class="save-button"
                onclick={saveProfile}
                disabled={saving}
              >
                {saving ? 'Saving...' : 'Save changes'}
              </button>
            </div>

          </div>

        {:else}
          <div class="info-list">
            <div class="info-row">
              <span>Full name</span>
              <strong>{profile.full_name || 'Not provided'}</strong>
            </div>

            <div class="info-row">
              <span>Username</span>
              <strong>@{profile.username}</strong>
            </div>

            <div class="info-row">
              <span>Gender</span>
              <strong>
                {profile.gender
                  ? profile.gender.charAt(0).toUpperCase() + profile.gender.slice(1)
                  : 'Not specified'}
              </strong>
            </div>

            <div class="info-row">
              <span>Birth year</span>
              <strong>{profile.birth_year || 'Not provided'}</strong>
            </div>
          </div>
        {/if}
      </section>

      <!-- Account details -->
      <section class="profile-section">
        <div class="section-heading">
          <div>
            <h2>Account information</h2>
            <p>Your account details.</p>
          </div>
        </div>

        <div class="info-list">
          <div class="info-row">
            <span>Email address</span>
            <strong class="email-value">{email}</strong>
          </div>

          <div class="info-row">
            <span>Member since</span>
            <strong>{memberSince}</strong>
          </div>

          <div class="info-row">
            <span>Account status</span>
            <strong class="active-status">
              <i></i>
              Active
            </strong>
          </div>
        </div>
      </section>

      <!-- Privacy note -->
      <section class="privacy-note">
        <div class="privacy-icon">
          <svg viewBox="0 0 24 24" fill="none">
            <rect
              x="4"
              y="10"
              width="16"
              height="11"
              rx="2"
              stroke="currentColor"
              stroke-width="1.6"
            />
            <path
              d="M8 10V7A4 4 0 0 1 16 7V10"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
            />
          </svg>
        </div>

        <div>
          <strong>Your privacy matters.</strong>
          <p>
            Your email address is used for account access
            and is not displayed in your public profile.
          </p>
        </div>
      </section>

      <button
        type="button"
        class="settings-shortcut"
        onclick={() => onNavigate?.('settings')}
      >
        <span>Account settings</span>
        <span>→</span>
      </button>

      <button
        type="button"
        class="signout-button"
        onclick={() => showSignOutModal = true}
      >
        Sign out
      </button>

    {:else}
      <div class="loading-card">
        <strong>Profile unavailable</strong>
        <p>Please sign in again to access your profile.</p>
      </div>
    {/if}

    <footer class="profile-footer">
      <strong>Connect.</strong>
      <p>Meaningful conversations, without the noise.</p>
    </footer>

  </main>

  <BottomNav
    activeTab="profile"
    onNavigate={(tab) => onNavigate?.(tab)}
  />

  <Modal
    open={showSignOutModal}
    title="Sign out?"
    description="You will need to sign in again to continue using Connect."
    confirmText="Sign out"
    variant="danger"
    onConfirm={handleSignOut}
    onCancel={() => showSignOutModal = false}
  />

</div>

<style>
  .profile-page {
    min-height: 100vh;
    padding-bottom: 90px;
    background: var(--background, #f7f8fc);
    color: var(--text, #151927);
  }

  .profile-content {
    width: min(100% - 32px, 650px);
    margin: 0 auto;
  }

  .profile-intro {
    padding: 27px 0 22px;
  }

  .eyebrow {
    color: var(--accent, #5265d8);
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 1.5px;
  }

  .profile-intro h1 {
    margin: 8px 0 6px;
    font-size: 27px;
    font-weight: 850;
    letter-spacing: -1px;
  }

  .profile-intro p {
    margin: 0;
    color: var(--muted, #858b9b);
    font-size: 11px;
  }

  .identity-card {
    padding: 19px;
    display: flex;
    align-items: center;
    gap: 15px;
    border: 1px solid var(--border, #e8eaf0);
    border-radius: 16px;
    background: var(--surface, #ffffff);
  }

  .avatar {
    width: 58px;
    height: 58px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 18px;
    background: var(--accent-soft, #edf0ff);
    color: var(--accent, #5265d8);
    font-size: 24px;
    font-weight: 850;
  }

  .identity-details {
    min-width: 0;
  }

  .identity-details h2 {
    margin: 0;
    overflow-wrap: anywhere;
    font-size: 16px;
    font-weight: 800;
  }

  .identity-details > span {
    display: block;
    margin-top: 5px;
    color: var(--muted, #858b9b);
    font-size: 10px;
  }

  .member-label {
    margin-top: 9px;
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--success, #20ad79);
    font-size: 9px;
    font-weight: 750;
  }

  .member-label span,
  .active-status i {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--success, #20ad79);
  }

  .profile-section {
    margin-top: 13px;
    padding: 17px 15px;
    border: 1px solid var(--border, #e8eaf0);
    border-radius: 15px;
    background: var(--surface, #ffffff);
  }

  .section-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 15px;
  }

  .section-heading h2 {
    margin: 0;
    font-size: 13px;
    font-weight: 800;
  }

  .section-heading p {
    margin: 5px 0 0;
    color: var(--muted, #858b9b);
    font-size: 9px;
  }

  .edit-button {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 7px 10px;
    border: 0;
    border-radius: 8px;
    background: var(--accent-soft, #edf0ff);
    color: var(--accent, #5265d8);
    font-family: inherit;
    font-size: 10px;
    font-weight: 750;
  }

  .edit-button svg {
    width: 13px;
    height: 13px;
  }

  .info-list {
    display: flex;
    flex-direction: column;
  }

  .info-row {
    min-width: 0;
    padding: 11px 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border-bottom: 1px solid var(--border, #e8eaf0);
  }

  .info-row:last-child {
    border-bottom: 0;
  }

  .info-row > span {
    flex-shrink: 0;
    color: var(--muted, #858b9b);
    font-size: 10px;
  }

  .info-row > strong {
    min-width: 0;
    overflow-wrap: anywhere;
    text-align: right;
    font-size: 10px;
    font-weight: 700;
  }

  .email-value {
    max-width: 62%;
  }

  .active-status {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--success, #20ad79);
  }

  .edit-form {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .edit-form label {
    margin-top: 7px;
    font-size: 10px;
    font-weight: 700;
  }

  .edit-form input,
  .edit-form select {
    width: 100%;
    min-height: 41px;
    padding: 0 11px;
    box-sizing: border-box;
    border: 1px solid var(--border, #e8eaf0);
    border-radius: 9px;
    outline: none;
    background: var(--background, #f7f8fc);
    color: var(--text, #151927);
    font-family: inherit;
    font-size: 11px;
  }

  .edit-form input:focus,
  .edit-form select:focus {
    border-color: var(--accent, #5265d8);
  }

  .username-input {
    display: flex;
    align-items: center;
    gap: 7px;
    padding-left: 11px;
    border: 1px solid var(--border, #e8eaf0);
    border-radius: 9px;
    background: var(--background, #f7f8fc);
    color: var(--muted, #858b9b);
  }

  .username-input input {
    border: 0;
    background: transparent;
  }

  .form-actions {
    margin-top: 12px;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 9px;
  }

  .form-actions button {
    min-height: 40px;
    border: 0;
    border-radius: 9px;
    font-family: inherit;
    font-size: 10px;
    font-weight: 750;
  }

  .cancel-button {
    background: var(--surface-muted, #f1f2f6);
    color: var(--text, #151927);
  }

  .save-button {
    background: var(--accent, #5265d8);
    color: #ffffff;
  }

  .form-actions button:disabled {
    opacity: .55;
  }

  .privacy-note {
    margin-top: 13px;
    padding: 14px;
    display: flex;
    align-items: flex-start;
    gap: 10px;
    border: 1px solid var(--border, #e8eaf0);
    border-radius: 12px;
    background: var(--surface, #ffffff);
  }

  .privacy-icon {
    width: 34px;
    height: 34px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 10px;
    background: var(--accent-soft, #edf0ff);
    color: var(--accent, #5265d8);
  }

  .privacy-icon svg {
    width: 18px;
    height: 18px;
  }

  .privacy-note strong {
    font-size: 10px;
  }

  .privacy-note p {
    margin: 5px 0 0;
    color: var(--muted, #858b9b);
    font-size: 9px;
    line-height: 1.6;
  }

  .settings-shortcut {
    width: 100%;
    margin-top: 13px;
    padding: 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border: 1px solid var(--border, #e8eaf0);
    border-radius: 11px;
    background: var(--surface, #ffffff);
    color: var(--text, #151927);
    font-family: inherit;
    font-size: 11px;
    font-weight: 700;
  }

  .settings-shortcut span:last-child {
    color: var(--accent, #5265d8);
    font-size: 18px;
  }

  .signout-button {
    width: 100%;
    min-height: 42px;
    margin-top: 10px;
    border: 1px solid var(--danger, #e34e65);
    border-radius: 10px;
    background: var(--danger-soft, #fff0f1);
    color: var(--danger, #e34e65);
    font-family: inherit;
    font-size: 11px;
    font-weight: 800;
  }

  .profile-footer {
    padding: 25px 0 12px;
    text-align: center;
  }

  .profile-footer strong {
    font-size: 11px;
    letter-spacing: 1px;
  }

  .profile-footer p {
    margin: 5px 0;
    color: var(--muted, #858b9b);
    font-size: 9px;
  }

  .notice {
    margin-bottom: 12px;
    padding: 10px 12px;
    border-radius: 9px;
    font-size: 10px;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .error-notice {
    background: var(--danger-soft, #fff0f1);
    color: var(--danger, #e34e65);
  }

  .success-notice {
    background: var(--success-soft, #e8f8f1);
    color: var(--success, #20ad79);
  }

  .loading-card {
    min-height: 150px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    border: 1px solid var(--border, #e8eaf0);
    border-radius: 14px;
    background: var(--surface, #ffffff);
    color: var(--muted, #858b9b);
    font-size: 11px;
    text-align: center;
  }

  .loading-card span {
    width: 17px;
    height: 17px;
    border: 2px solid var(--border, #e8eaf0);
    border-top-color: var(--accent, #5265d8);
    border-radius: 50%;
    animation: spin .8s linear infinite;
  }

  .loading-card strong {
    color: var(--text, #151927);
  }

  .loading-card p {
    margin: 0;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  @media (prefers-reduced-motion: reduce) {
    .loading-card span {
      animation: none;
    }
  }
</style>
