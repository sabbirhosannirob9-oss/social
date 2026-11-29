<script lang="ts">
  interface Slide {
    badge: string;
    title: string;
    description: string;
  }

  interface Props {
    theme?: 'light' | 'dark';
    onComplete?: () => void;
    onSkip?: () => void;
  }

  let {
    theme = 'light',
    onComplete,
    onSkip
  }: Props = $props();

  const slides: Slide[] = [
    {
      badge: 'REAL-TIME CHAT',
      title: 'Instant & meaningful conversations.',
      description:
        'Connect directly with people online and start real-time chats without unnecessary noise.'
    },
    {
      badge: 'SMART DISCOVERY',
      title: 'Find people that match your vibe.',
      description:
        'Explore active members, customize your matching preferences, and build genuine connections.'
    },
    {
      badge: 'PRIVACY FIRST',
      title: 'Your chats stay under your control.',
      description:
        'Enjoy built-in message translation, quick blocking options, and temporary local chat history.'
    }
  ];

  let currentIndex = $state(0);

  const isLastSlide = $derived(currentIndex === slides.length - 1);
  const currentSlide = $derived(slides[currentIndex]);

  function handleNext() {
    if (isLastSlide) {
      onComplete?.();
      return;
    }
    currentIndex += 1;
  }

  function handleBack() {
    if (currentIndex > 0) {
      currentIndex -= 1;
    }
  }
</script>

<svelte:head>
  <title>Welcome — Connect.</title>
  <meta
    name="description"
    content="Get started with Connect for real-time private conversations."
  />
</svelte:head>

<div class="onboarding-page" data-theme={theme}>
  <header class="onboarding-header">
    <span class="brand-mark">Connect.</span>

    <button
      type="button"
      class="skip-button"
      onclick={() => (onSkip ? onSkip() : onComplete?.())}
    >
      Skip
    </button>
  </header>

  <main class="onboarding-main">
    <div class="slide-card">
      <div class="illustration-box" aria-hidden="true">
        <span class="badge-pill">{currentSlide.badge}</span>
        <div class="graphic-ring">
          <div class="graphic-core">
            {#if currentIndex === 0}
              <svg viewBox="0 0 24 24" fill="none">
                <path
                  d="M20 11.5A7.5 7.5 0 0 1 12.5 19H5L3 21V11.5A7.5 7.5 0 0 1 10.5 4H12.5A7.5 7.5 0 0 1 20 11.5Z"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linejoin="round"
                />
              </svg>
            {:else if currentIndex === 1}
              <svg viewBox="0 0 24 24" fill="none">
                <circle
                  cx="12"
                  cy="8"
                  r="4"
                  stroke="currentColor"
                  stroke-width="1.8"
                />
                <path
                  d="M4.5 20C4.5 16.96 7.86 14.5 12 14.5C16.14 14.5 19.5 16.96 19.5 20"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                />
              </svg>
            {:else}
              <svg viewBox="0 0 24 24" fill="none">
                <rect
                  x="5"
                  y="11"
                  width="14"
                  height="9"
                  rx="2.5"
                  stroke="currentColor"
                  stroke-width="1.8"
                />
                <path
                  d="M8 11V7.5C8 5.57 9.57 4 11.5 4H12.5C14.43 4 16 5.57 16 7.5V11"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                />
              </svg>
            {/if}
          </div>
        </div>
      </div>

      <h1 class="slide-title">{currentSlide.title}</h1>
      <p class="slide-description">{currentSlide.description}</p>

      <div class="dots" role="tablist" aria-label="Onboarding steps">
        {#each slides as slide, index (slide.badge)}
          <button
            type="button"
            class="dot"
            class:active={index === currentIndex}
            aria-label={`Step ${index + 1}`}
            aria-selected={index === currentIndex}
            onclick={() => (currentIndex = index)}
          ></button>
        {/each}
      </div>
    </div>
  </main>

  <footer class="onboarding-footer">
    {#if currentIndex > 0}
      <button type="button" class="secondary-btn" onclick={handleBack}>
        Back
      </button>
    {/if}

    <button type="button" class="primary-btn" onclick={handleNext}>
      {isLastSlide ? 'Get Started' : 'Continue'}
    </button>
  </footer>
</div>

<style>
  .onboarding-page {
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 18px 20px max(22px, env(safe-area-inset-bottom));
    background: var(--background, #f7f8fc);
    color: var(--text, #151927);
    box-sizing: border-box;
  }

  .onboarding-header {
    width: min(100%, 520px);
    margin: 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .brand-mark {
    font-size: 18px;
    font-weight: 850;
    letter-spacing: -0.5px;
    color: var(--accent, #5265d8);
  }

  .skip-button {
    padding: 6px 12px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--muted, #858b9b);
    font-family: inherit;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
  }

  .skip-button:hover {
    color: var(--text, #151927);
    background: var(--surface-muted, #f1f2f6);
  }

  .onboarding-main {
    width: min(100%, 520px);
    margin: auto;
    padding: 20px 0;
  }

  .slide-card {
    padding: 28px 22px;
    border: 1px solid var(--border, #e8eaf0);
    border-radius: 22px;
    background: var(--surface, #ffffff);
    text-align: center;
    box-shadow: 0 12px 36px rgba(15, 23, 42, 0.05);
  }

  .illustration-box {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
    margin-bottom: 22px;
  }

  .badge-pill {
    padding: 5px 10px;
    border-radius: 999px;
    background: var(--accent-soft, #edf0ff);
    color: var(--accent, #5265d8);
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 1px;
  }

  .graphic-ring {
    width: 92px;
    height: 92px;
    border-radius: 28px;
    display: grid;
    place-items: center;
    background: var(--accent-soft, #edf0ff);
  }

  .graphic-core {
    width: 56px;
    height: 56px;
    border-radius: 18px;
    display: grid;
    place-items: center;
    background: var(--accent, #5265d8);
    color: #ffffff;
  }

  .graphic-core svg {
    width: 28px;
    height: 28px;
  }

  .slide-title {
    margin: 0 auto 10px;
    max-width: 340px;
    font-size: 24px;
    line-height: 1.25;
    letter-spacing: -0.6px;
    font-weight: 850;
  }

  .slide-description {
    margin: 0 auto 22px;
    max-width: 360px;
    font-size: 13px;
    line-height: 1.65;
    color: var(--muted, #858b9b);
  }

  .dots {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }

  .dot {
    width: 8px;
    height: 8px;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: var(--border, #d8dde8);
    cursor: pointer;
    transition: width 0.2s ease, background-color 0.2s ease;
  }

  .dot.active {
    width: 22px;
    background: var(--accent, #5265d8);
  }

  .onboarding-footer {
    width: min(100%, 520px);
    margin: 0 auto;
    display: flex;
    gap: 10px;
  }

  .primary-btn,
  .secondary-btn {
    min-height: 46px;
    border-radius: 12px;
    font-family: inherit;
    font-size: 13px;
    font-weight: 750;
    cursor: pointer;
  }

  .primary-btn {
    flex: 1;
    border: 0;
    background: var(--accent, #5265d8);
    color: #ffffff;
  }

  .secondary-btn {
    padding: 0 18px;
    border: 1px solid var(--border, #e8eaf0);
    background: var(--surface, #ffffff);
    color: var(--text, #151927);
  }
</style>
