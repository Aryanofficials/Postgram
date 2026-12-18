(function () {
  const socket = typeof io !== 'undefined' ? io() : null;
  const DEEP_CLOCK_DURATION_MS = 650;

  function triggerHaptic(pattern = 45) {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch (e) {}
    }
  }

  // Strong, feelable haptic tap feedback on any icon, button, or nav link tap
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.target.closest('button, a, [role="button"], label, svg, i')) {
        triggerHaptic(45);
      }
    },
    { passive: true }
  );

  function showToast(message, tone = 'lime') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toneClasses = {
      lime: 'border-lime/60 text-lime',
      purple: 'border-electric/70 text-electric',
      amber: 'border-amber/70 text-amber',
      crimson: 'border-crimson/70 text-crimson',
    };

    const el = document.createElement('div');
    el.className = `aura-float-toast pointer-events-auto aura-glass border ${toneClasses[tone] || toneClasses.lime} rounded-xl px-3.5 py-2.5 text-xs font-display font-bold shadow-xl`;
    el.textContent = message;
    container.appendChild(el);

    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 2600);
  }

  function spawnFloatingAura(targetEl, text, color = '#CCFF00') {
    if (!targetEl) return;
    const rect = targetEl.getBoundingClientRect();
    const pop = document.createElement('div');
    pop.className = 'floating-aura-pop';
    pop.textContent = text;
    pop.style.left = `${rect.left + rect.width / 2}px`;
    pop.style.top = `${rect.top - 6}px`;
    pop.style.color = color;
    document.body.appendChild(pop);
    setTimeout(() => pop.remove(), 980);
  }

  function spawnBurst(targetEl, emojis = ['⚡', '✨', '🤌']) {
    if (!targetEl) return;
    const rect = targetEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const count = 9;

    for (let i = 0; i < count; i++) {
      const p = document.createElement('div');
      p.className = 'burst-particle';
      p.textContent = emojis[i % emojis.length];
      const angle = (Math.PI * 2 * i) / count + (Math.random() * 0.4 - 0.2);
      const dist = 42 + Math.random() * 44;
      p.style.left = `${cx}px`;
      p.style.top = `${cy}px`;
      p.style.setProperty('--tx', `${Math.cos(angle) * dist}px`);
      p.style.setProperty('--ty', `${Math.sin(angle) * dist - 14}px`);
      p.style.setProperty('--rot', `${Math.round(Math.random() * 140 - 70)}deg`);
      document.body.appendChild(p);
      setTimeout(() => p.remove(), 780);
    }
  }

  function animateCount(el, newVal) {
    if (!el) return;
    if (String(el.textContent) !== String(newVal)) {
      el.textContent = newVal;
      el.classList.remove('count-pop');
      void el.offsetWidth;
      el.classList.add('count-pop');
    }
  }

  async function apiRequest(url, options = {}) {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      },
      ...options,
    });

    if (res.status === 401) {
      showToast('Log in or click Demo Gen-Z Account to react!', 'crimson');
      return null;
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.error || 'Action failed', 'crimson');
      return null;
    }
    return data;
  }

  // --- Composer Live Character Counter & Image Preview ---
  function initComposerEnhancements() {
    const textarea = document.getElementById('composer-textarea');
    const charCount = document.getElementById('composer-char-count');
    const fileInput = document.getElementById('composer-image-input');
    const previewWrap = document.getElementById('composer-preview-wrap');
    const previewImg = document.getElementById('composer-preview-img');
    const clearPreviewBtn = document.getElementById('composer-clear-preview');
    const uploadLabel = document.getElementById('upload-label');

    if (textarea && charCount) {
      textarea.addEventListener('input', () => {
        const len = textarea.value.length;
        charCount.textContent = `${len}/500`;
        charCount.classList.toggle('text-amber', len > 420);
      });
    }

    if (fileInput && previewWrap && previewImg) {
      fileInput.addEventListener('change', () => {
        const file = fileInput.files && fileInput.files[0];
        if (!file) return;
        if (uploadLabel) uploadLabel.textContent = file.name.slice(0, 18);
        const reader = new FileReader();
        reader.onload = (ev) => {
          previewImg.src = ev.target.result;
          previewWrap.classList.remove('hidden');
        };
        reader.readAsDataURL(file);
      });
    }

    if (clearPreviewBtn && fileInput && previewWrap) {
      clearPreviewBtn.addEventListener('click', () => {
        fileInput.value = '';
        previewWrap.classList.add('hidden');
        if (uploadLabel) uploadLabel.textContent = 'Add Image';
      });
    }
  }

  // --- Hold-to-Charge "Clock It" 🤌 ---
  function initClockItButtons() {
    document.querySelectorAll('[data-clock-btn]').forEach((btn) => {
      const postId = btn.getAttribute('data-clock-btn');
      const fillEl = btn.querySelector('.clock-fill');
      let rafId = null;
      let startTime = 0;
      let isHolding = false;
      let deepTriggered = false;

      function resetFill() {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = null;
        isHolding = false;
        btn.classList.remove('charging');
        if (fillEl) fillEl.style.width = '0%';
      }

      async function sendClock(mode) {
        if (mode === 'deep') {
          triggerHaptic([70, 35, 95]);
          btn.classList.add('deep-burst');
          spawnBurst(btn, ['🤌', '⚡', '💜', '✨']);
          setTimeout(() => btn.classList.remove('deep-burst'), 520);
        }

        const data = await apiRequest(`/api/posts/${postId}/clock`, {
          method: 'POST',
          body: JSON.stringify({ mode }),
        });
        if (!data) return;

        updateClockDOM(postId, data.clockedCount, data.deepClockedCount);
        btn.classList.toggle('bg-electric/20', Boolean(data.userClockMode));
        btn.classList.toggle('border-electric', Boolean(data.userClockMode));
        btn.classList.toggle('text-white', Boolean(data.userClockMode));
        btn.classList.toggle('bg-obsidian', !data.userClockMode);
        btn.classList.toggle('border-borderline', !data.userClockMode);
        btn.classList.toggle('text-zinc-300', !data.userClockMode);

        if (data.deltaAura > 0) {
          spawnFloatingAura(
            btn,
            mode === 'deep' ? `+${data.deltaAura} DEEP CLOCK 🤌` : `+${data.deltaAura} AURA`,
            '#6366F1'
          );
          showToast(
            mode === 'deep'
              ? `🤌 DEEP CLOCK! +${data.deltaAura} Aura to author`
              : `🤌 Clocked! +${data.deltaAura} Aura`,
            'purple'
          );
        } else if (data.deltaAura < 0) {
          showToast('Un-clocked', 'purple');
        }
      }

      function tick(now) {
        if (!isHolding) return;
        const elapsed = now - startTime;
        const pct = Math.min(100, (elapsed / DEEP_CLOCK_DURATION_MS) * 100);
        if (fillEl) fillEl.style.width = `${pct}%`;

        if (elapsed >= DEEP_CLOCK_DURATION_MS && !deepTriggered) {
          deepTriggered = true;
          resetFill();
          sendClock('deep');
          return;
        }
        rafId = requestAnimationFrame(tick);
      }

      btn.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        isHolding = true;
        deepTriggered = false;
        startTime = performance.now();
        btn.classList.add('charging');
        rafId = requestAnimationFrame(tick);
      });

      btn.addEventListener('pointerup', () => {
        if (!isHolding) return;
        const elapsed = performance.now() - startTime;
        resetFill();
        if (!deepTriggered && elapsed < DEEP_CLOCK_DURATION_MS) {
          sendClock('tap');
        }
      });

      btn.addEventListener('pointerleave', () => {
        if (isHolding && !deepTriggered) {
          resetFill();
        }
      });

      btn.addEventListener('pointercancel', () => {
        resetFill();
      });
    });
  }

  function updateClockDOM(postId, clockedCount, deepClockedCount) {
    const card = document.querySelector(`[data-post-card="${postId}"]`);
    if (!card) return;
    animateCount(card.querySelector('[data-clock-count]'), clockedCount);
    animateCount(card.querySelector('[data-deep-clock-count]'), deepClockedCount);
  }

  // --- Spitting Bars 🎤 ---
  function updateBarsDOM(postId, barsCount, isCertifiedBars) {
    const card = document.querySelector(`[data-post-card="${postId}"]`);
    if (!card) return;
    animateCount(card.querySelector('[data-bars-count]'), barsCount);

    const badge = card.querySelector('[data-certified-bars-badge]');
    const badgesRow = card.querySelector('[data-post-badges]');
    if (isCertifiedBars) {
      card.classList.add('certified-bars-card');
      if (badge) badge.classList.replace('hidden', 'inline-flex');
      if (badgesRow) badgesRow.classList.remove('hidden');
    } else {
      card.classList.remove('certified-bars-card');
      if (badge) badge.classList.replace('inline-flex', 'hidden');
    }
  }

  // --- Bussin' / Slaps 🎧 ---
  function updateSlapsDOM(postId, slapsCount, isCertifiedSlaps) {
    const card = document.querySelector(`[data-post-card="${postId}"]`);
    if (!card) return;
    animateCount(card.querySelector('[data-slaps-count]'), slapsCount);

    const sticker = card.querySelector('[data-slaps-sticker]');
    if (sticker) {
      sticker.classList.toggle('hidden', !isCertifiedSlaps);
    }
  }

  // --- Dual-Mode Cooked Tug-of-War ---
  function updateCookDOM(postId, payload) {
    const card = document.querySelector(`[data-post-card="${postId}"]`);
    if (!card) return;

    animateCount(card.querySelector('[data-cook-count]'), payload.letEmCookCount);
    animateCount(card.querySelector('[data-cooked-count]'), payload.broIsCookedCount);
    const cookPctEl = card.querySelector('[data-cook-pct]');
    const cookedPctEl = card.querySelector('[data-cooked-pct]');
    const cookBar = card.querySelector('[data-cook-bar]');
    const cookedBar = card.querySelector('[data-cooked-bar]');
    const stamp = card.querySelector('[data-cooked-stamp]');
    const badgesRow = card.querySelector('[data-post-badges]');

    if (cookPctEl) cookPctEl.textContent = payload.cookPct;
    if (cookedPctEl) cookedPctEl.textContent = payload.cookedPct;
    if (cookBar) cookBar.style.width = `${payload.cookPct}%`;
    if (cookedBar) cookedBar.style.width = `${payload.cookedPct}%`;

    if (payload.isAbsolutelyCooked) {
      card.classList.add('absolutely-cooked-card');
      if (stamp) stamp.classList.replace('hidden', 'inline-flex');
      if (badgesRow) badgesRow.classList.remove('hidden');
    } else {
      card.classList.remove('absolutely-cooked-card');
      if (stamp) stamp.classList.replace('inline-flex', 'hidden');
    }
  }

  // --- Mog Battle DOM Updaters ---
  function updateMogVoteDOM(mogId, payload) {
    const mogCard = document.querySelector(`[data-mog-card="${mogId}"]`);
    if (!mogCard) return;

    animateCount(mogCard.querySelector('[data-mog-orig-count]'), payload.originalVotesCount);
    animateCount(mogCard.querySelector('[data-mog-chal-count]'), payload.challengerVotesCount);
    const origPct = mogCard.querySelector('[data-mog-orig-pct]');
    const chalPct = mogCard.querySelector('[data-mog-chal-pct]');
    const origBar = mogCard.querySelector('[data-mog-orig-bar]');
    const chalBar = mogCard.querySelector('[data-mog-chal-bar]');

    if (origPct) origPct.textContent = payload.origPct;
    if (chalPct) chalPct.textContent = payload.chalPct;
    if (origBar) origBar.style.width = `${payload.origPct}%`;
    if (chalBar) chalBar.style.width = `${payload.chalPct}%`;
  }

  function updateMogResolvedDOM(mogId, payload) {
    const mogCard = document.querySelector(`[data-mog-card="${mogId}"]`);
    if (!mogCard) return;

    const statusBadge = mogCard.querySelector('[data-mog-status-badge]');
    if (statusBadge) statusBadge.textContent = 'Resolved';

    const resolveBtn = mogCard.querySelector('[data-mog-resolve]');
    if (resolveBtn) resolveBtn.remove();

    mogCard.querySelectorAll('[data-mog-vote]').forEach((b) => {
      b.disabled = true;
    });

    const resultBox = mogCard.querySelector('[data-mog-result]');
    if (resultBox) {
      resultBox.classList.remove('hidden');
      if (payload.winner === 'tie') {
        resultBox.innerHTML = '<span>🤝 Deadlocked Tie! Nobody stole Aura.</span>';
      } else {
        resultBox.innerHTML = `<span>🗿 <strong>${payload.winnerName}</strong> won &amp; stole <strong>+${payload.auraStolen} Aura</strong>!</span><span class="px-2 py-0.5 rounded bg-lime text-obsidian font-display font-bold text-[10px]">MOGGER 🗿</span>`;
      }
    }
  }

  // --- Event Delegation for Bars, Slaps, Cook, Delete, Mog ---
  document.addEventListener('click', async (e) => {
    const barsBtn = e.target.closest('[data-bars-btn]');
    if (barsBtn) {
      const postId = barsBtn.getAttribute('data-bars-btn');
      const data = await apiRequest(`/api/posts/${postId}/bars`, { method: 'POST' });
      if (!data) return;

      updateBarsDOM(postId, data.barsCount, data.isCertifiedBars);
      barsBtn.classList.toggle('bg-amber/20', data.userBars);
      barsBtn.classList.toggle('border-amber', data.userBars);
      barsBtn.classList.toggle('text-amber', data.userBars);
      barsBtn.classList.toggle('bg-obsidian', !data.userBars);
      barsBtn.classList.toggle('border-borderline', !data.userBars);
      barsBtn.classList.toggle('text-zinc-300', !data.userBars);

      if (data.isCertifiedBars && data.userBars) {
        spawnBurst(barsBtn, ['🎤', '🔥', '👑', '✨']);
        spawnFloatingAura(barsBtn, 'CERTIFIED BARS! +4', '#F59E0B');
        showToast('🎤 CERTIFIED BARS UNLOCKED! (+4 Aura)', 'amber');
      } else if (data.deltaAura > 0) {
        spawnFloatingAura(barsBtn, '+4 BARS 🎤', '#F59E0B');
        showToast('🎤 Spitting Bars! +4 Aura', 'amber');
      }
      return;
    }

    const slapsBtn = e.target.closest('[data-slaps-btn]');
    if (slapsBtn) {
      const postId = slapsBtn.getAttribute('data-slaps-btn');
      const data = await apiRequest(`/api/posts/${postId}/slaps`, { method: 'POST' });
      if (!data) return;

      updateSlapsDOM(postId, data.slapsCount, data.isCertifiedSlaps);
      slapsBtn.classList.toggle('bg-lime/20', data.userSlaps);
      slapsBtn.classList.toggle('border-lime', data.userSlaps);
      slapsBtn.classList.toggle('text-lime', data.userSlaps);
      slapsBtn.classList.toggle('bg-obsidian', !data.userSlaps);
      slapsBtn.classList.toggle('border-borderline', !data.userSlaps);
      slapsBtn.classList.toggle('text-zinc-300', !data.userSlaps);

      if (data.isCertifiedSlaps && data.userSlaps) {
        spawnBurst(slapsBtn, ['🎧', '💚', '⚡', '🔥']);
        spawnFloatingAura(slapsBtn, 'CERTIFIED SLAPS! +3', '#10B981');
        showToast('🎧 CERTIFIED SLAPS UNLOCKED! (+3 Aura)', 'lime');
      } else if (data.deltaAura > 0) {
        spawnFloatingAura(slapsBtn, '+3 SLAPS 🎧', '#10B981');
        showToast('🎧 Certified Slaps! +3 Aura', 'lime');
      }
      return;
    }

    const cookBtn = e.target.closest('[data-cook-btn], [data-cooked-btn]');
    if (cookBtn) {
      const postId = cookBtn.getAttribute('data-cook-btn') || cookBtn.getAttribute('data-cooked-btn');
      const side = cookBtn.getAttribute('data-cook-side');
      const data = await apiRequest(`/api/posts/${postId}/cook`, {
        method: 'POST',
        body: JSON.stringify({ side }),
      });
      if (!data) return;

      updateCookDOM(postId, data);

      const card = document.querySelector(`[data-post-card="${postId}"]`);
      if (card) {
        const letCookBtn = card.querySelector('[data-cook-btn]');
        const broCookedBtn = card.querySelector('[data-cooked-btn]');
        if (letCookBtn) {
          const isCook = data.userCookSide === 'cook';
          letCookBtn.classList.toggle('bg-lime', isCook);
          letCookBtn.classList.toggle('text-obsidian', isCook);
          letCookBtn.classList.toggle('border-lime', isCook);
          letCookBtn.classList.toggle('bg-card', !isCook);
          letCookBtn.classList.toggle('text-zinc-300', !isCook);
        }
        if (broCookedBtn) {
          const isCooked = data.userCookSide === 'cooked';
          broCookedBtn.classList.toggle('bg-crimson', isCooked);
          broCookedBtn.classList.toggle('text-white', isCooked);
          broCookedBtn.classList.toggle('border-crimson', isCooked);
          broCookedBtn.classList.toggle('bg-card', !isCooked);
          broCookedBtn.classList.toggle('text-zinc-300', !isCooked);
        }
      }

      if (data.userCookSide === 'cook') {
        spawnFloatingAura(cookBtn, '+5 COOK 👨‍🍳', '#10B981');
        showToast("👨‍🍳 Let 'Em Cook! +5 Aura", 'lime');
      } else if (data.userCookSide === 'cooked') {
        spawnFloatingAura(cookBtn, '-5 COOKED 💀', '#F43F5E');
        showToast('💀 Bro is Cooked! -5 Aura', 'crimson');
      }
      return;
    }

    const deleteBtn = e.target.closest('[data-delete-post]');
    if (deleteBtn) {
      const postId = deleteBtn.getAttribute('data-delete-post');
      const isDirty = deleteBtn.getAttribute('data-dirty-delete') === 'true';
      const msg = isDirty
        ? '⚠️ DIRTY DELETE WARNING: Deleting within 10 minutes costs -15 Aura and marks your profile. Proceed?'
        : 'Delete this post?';

      if (!window.confirm(msg)) return;

      const data = await apiRequest(`/api/posts/${postId}`, { method: 'DELETE' });
      if (!data) return;

      const card = document.querySelector(`[data-post-card="${postId}"]`);
      if (card) {
        card.style.transition = 'all 0.28s ease';
        card.style.opacity = '0';
        card.style.transform = 'scale(0.95)';
        setTimeout(() => card.remove(), 280);
      }

      if (data.dirtyDelete) {
        showToast('🗑️ Dirty Delete! -15 Aura penalty applied', 'crimson');
      } else {
        showToast('Post deleted', 'lime');
      }
      return;
    }

    const openMogBtn = e.target.closest('[data-open-mog-modal]');
    if (openMogBtn) {
      const postId = openMogBtn.getAttribute('data-open-mog-modal');
      const modal = document.getElementById('mog-modal');
      const input = document.getElementById('mog-target-post-id');
      if (modal && input) {
        input.value = postId;
        modal.classList.remove('hidden');
        modal.classList.add('flex');
      }
      return;
    }

    const mogVoteBtn = e.target.closest('[data-mog-vote]');
    if (mogVoteBtn) {
      const mogId = mogVoteBtn.getAttribute('data-mog-vote');
      const side = mogVoteBtn.getAttribute('data-mog-side');
      const data = await apiRequest(`/api/mog/${mogId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ side }),
      });
      if (!data) return;

      updateMogVoteDOM(mogId, data);

      const mogCard = document.querySelector(`[data-mog-card="${mogId}"]`);
      if (mogCard) {
        const origBtn = mogCard.querySelector('[data-mog-side="original"]');
        const chalBtn = mogCard.querySelector('[data-mog-side="challenger"]');
        if (origBtn) {
          const active = data.userMogVote === 'original';
          origBtn.classList.toggle('bg-electric', active);
          origBtn.classList.toggle('text-white', active);
          origBtn.classList.toggle('border-electric', active);
          origBtn.classList.toggle('bg-obsidian', !active);
          origBtn.classList.toggle('text-zinc-300', !active);
        }
        if (chalBtn) {
          const active = data.userMogVote === 'challenger';
          chalBtn.classList.toggle('bg-lime', active);
          chalBtn.classList.toggle('text-obsidian', active);
          chalBtn.classList.toggle('border-lime', active);
          chalBtn.classList.toggle('bg-obsidian', !active);
          chalBtn.classList.toggle('text-zinc-300', !active);
        }
      }
      spawnFloatingAura(mogVoteBtn, '🗿 LOCKED IN', '#10B981');
      showToast('🗿 Mog vote locked in!', 'lime');
      return;
    }

    const mogResolveBtn = e.target.closest('[data-mog-resolve]');
    if (mogResolveBtn) {
      const mogId = mogResolveBtn.getAttribute('data-mog-resolve');
      const data = await apiRequest(`/api/mog/${mogId}/resolve`, { method: 'POST' });
      if (!data) return;

      spawnBurst(mogResolveBtn, ['🗿', '🏆', '⚡', '🔥']);
      updateMogResolvedDOM(mogId, data);
      showToast(
        data.winner === 'tie'
          ? '🤝 Mog Battle ended in a tie!'
          : `🗿 ${data.winnerName} won & stole +${data.auraStolen} Aura!`,
        'lime'
      );
      return;
    }

    // Follow / Unfollow User
    const followBtn = e.target.closest('[data-follow-btn]');
    if (followBtn) {
      const targetUserId = followBtn.getAttribute('data-follow-btn');
      const data = await apiRequest(`/api/users/${targetUserId}/follow`, { method: 'POST' });
      if (!data) return;

      document.querySelectorAll(`[data-follow-btn="${targetUserId}"]`).forEach((btn) => {
        btn.setAttribute('data-following', data.isFollowing ? 'true' : 'false');
        const isProfileBtn = btn.closest('section');
        if (data.isFollowing) {
          btn.textContent = isProfileBtn ? 'Following (Unfollow)' : 'Following';
          btn.className = btn.className
            .replace(/bg-slate-900|dark:bg-teal-500|text-white|hover:opacity-90/g, '')
            .trim() + ' aura-pill-btn text-zinc-400';
        } else {
          btn.textContent = 'Follow';
          btn.className = btn.className.replace(/aura-pill-btn|text-zinc-400/g, '').trim() +
            ' bg-slate-900 dark:bg-teal-500 text-white hover:opacity-90';
        }
      });

      document.querySelectorAll(`[data-profile-followers="${targetUserId}"]`).forEach((el) => {
        animateCount(el, data.followersCount);
      });

      showToast(data.isFollowing ? '✨ Following!' : 'Unfollowed user', 'lime');
      return;
    }

    // Dark / Light Theme Toggle
    const themeBtn = e.target.closest('[data-theme-toggle]');
    if (themeBtn) {
      const isDark = document.documentElement.classList.toggle('dark');
      try {
        localStorage.setItem('aura-theme', isDark ? 'dark' : 'light');
      } catch (err) {}
      showToast(isDark ? '🌙 Dark mode enabled' : '☀️ Light mode enabled', 'lime');
      return;
    }

    // Toggle Comments Drawer
    const toggleCommentsBtn = e.target.closest('[data-toggle-comments]');
    if (toggleCommentsBtn) {
      const postId = toggleCommentsBtn.getAttribute('data-toggle-comments');
      const section = document.querySelector(`[data-comments-section="${postId}"]`);
      if (section) section.classList.toggle('hidden');
      return;
    }

    // Delete Own Comment
    const deleteCommentBtn = e.target.closest('[data-delete-comment]');
    if (deleteCommentBtn) {
      const commentId = deleteCommentBtn.getAttribute('data-delete-comment');
      const data = await apiRequest(`/api/comments/${commentId}`, { method: 'DELETE' });
      if (!data) return;

      const item = document.querySelector(`[data-comment-item="${commentId}"]`);
      if (item) item.remove();
      const card = document.querySelector(`[data-post-card="${data.postId}"]`);
      if (card) animateCount(card.querySelector('[data-comments-count]'), data.commentsCount);
      showToast('Comment deleted', 'lime');
      return;
    }

    // Toggle Inline Reply Form
    const replyBtn = e.target.closest('[data-reply-btn]');
    if (replyBtn) {
      const commentId = replyBtn.getAttribute('data-reply-btn');
      const form = document.querySelector(`[data-reply-form="${commentId}"]`);
      if (form) {
        form.classList.toggle('hidden');
        if (!form.classList.contains('hidden')) {
          const input = form.querySelector('input[name="content"]');
          if (input) input.focus();
        }
      }
      return;
    }

    // Comment Feeling / Reaction Pill (🔥 💀 ❤️ 💯)
    const reactBtn = e.target.closest('[data-comment-react]');
    if (reactBtn) {
      const commentId = reactBtn.getAttribute('data-comment-react');
      const emoji = reactBtn.getAttribute('data-emoji');
      const data = await apiRequest(`/api/comments/${commentId}/react`, {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      });
      if (!data) return;

      updateCommentReactionsDOM(commentId, data.reactionCounts);
      reactBtn.classList.toggle('bg-lime/15', data.active);
      reactBtn.classList.toggle('border-lime', data.active);
      reactBtn.classList.toggle('text-lime', data.active);
      reactBtn.classList.toggle('border-borderline', !data.active);
      reactBtn.classList.toggle('text-zinc-400', !data.active);
      const emojiMap = { fire: '🔥', skull: '💀', heart: '❤️', hundred: '💯' };
      if (data.active) {
        spawnFloatingAura(reactBtn, emojiMap[emoji] || '✨', '#0EA5A4');
      }
    }
  });

  // --- Submit Comment or Reply Form ---
  document.addEventListener('submit', async (e) => {
    const replyForm = e.target.closest('[data-reply-form]');
    if (replyForm) {
      e.preventDefault();
      const parentCommentId = replyForm.getAttribute('data-reply-form');
      const postId = replyForm.getAttribute('data-post-id');
      const input = replyForm.querySelector('input[name="content"]');
      const content = input ? input.value.trim() : '';
      if (!content) return;

      input.value = '';
      replyForm.classList.add('hidden');
      const data = await apiRequest(`/api/posts/${postId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content, parentCommentId }),
      });
      if (!data) return;

      appendCommentDOM(postId, data.comment, data.commentsCount);
      showToast('↩ Reply posted!', 'lime');
      return;
    }

    const commentForm = e.target.closest('[data-comment-form]');
    if (!commentForm) return;
    e.preventDefault();

    const postId = commentForm.getAttribute('data-comment-form');
    const input = commentForm.querySelector('input[name="content"]');
    const content = input ? input.value.trim() : '';
    if (!content) return;

    input.value = '';
    const data = await apiRequest(`/api/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
    if (!data) return;

    appendCommentDOM(postId, data.comment, data.commentsCount);
    showToast('💬 Comment posted!', 'lime');
  });

  function buildReactionPills(commentId, counts = {}, isReply = false) {
    const rxMeta = [
      { key: 'fire', icon: '🔥' },
      { key: 'skull', icon: '💀' },
      { key: 'heart', icon: '❤️' },
      { key: 'hundred', icon: '💯' },
    ];
    const wrap = document.createElement('div');
    wrap.className = `flex flex-wrap items-center ${isReply ? 'gap-1' : 'gap-1.5'}`;
    rxMeta.forEach((rx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-comment-react', commentId);
      btn.setAttribute('data-emoji', rx.key);
      btn.className = `inline-flex items-center gap-1 ${
        isReply ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      } rounded-full border border-borderline text-zinc-400 hover:border-lime/50 font-semibold transition`;
      btn.innerHTML = `<span>${rx.icon}</span><span data-react-count>${counts[rx.key] || 0}</span>`;
      wrap.appendChild(btn);
    });
    return wrap;
  }

  function updateCommentReactionsDOM(commentId, reactionCounts) {
    const item = document.querySelector(`[data-comment-item="${commentId}"]`);
    if (!item || !reactionCounts) return;
    Object.entries(reactionCounts).forEach(([emoji, count]) => {
      const btn = item.querySelector(`[data-comment-react="${commentId}"][data-emoji="${emoji}"]`);
      if (btn) {
        const countEl = btn.querySelector('[data-react-count]');
        if (countEl) animateCount(countEl, count);
      }
    });
  }

  function appendCommentDOM(postId, comment, commentsCount) {
    const card = document.querySelector(`[data-post-card="${postId}"]`);
    if (!card) return;
    animateCount(card.querySelector('[data-comments-count]'), commentsCount);

    if (card.querySelector(`[data-comment-item="${comment._id}"]`)) return;

    // Nested reply
    if (comment.parentComment) {
      const repliesList = card.querySelector(`[data-replies-list="${comment.parentComment}"]`);
      if (!repliesList) return;
      repliesList.classList.remove('hidden');

      const item = document.createElement('div');
      item.setAttribute('data-comment-item', comment._id);
      item.className = 'rounded-xl bg-obsidian/50 px-2.5 py-2 text-[11px] space-y-1.5';

      const topRow = document.createElement('div');
      topRow.className = 'flex items-start justify-between gap-2';
      const left = document.createElement('div');
      left.className = 'min-w-0';
      const authorLink = document.createElement('a');
      authorLink.href = `/profile/${comment.author.username}`;
      authorLink.className = 'font-display font-bold text-white hover:text-lime transition mr-1';
      authorLink.textContent = comment.author.displayName || comment.author.username;
      const textSpan = document.createElement('span');
      textSpan.className = 'text-zinc-300 break-words';
      textSpan.textContent = comment.content;
      left.appendChild(authorLink);
      left.appendChild(textSpan);
      topRow.appendChild(left);

      if (window.AURA_CURRENT_USER_ID && comment.author._id === window.AURA_CURRENT_USER_ID) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.setAttribute('data-delete-comment', comment._id);
        delBtn.className = 'text-zinc-400 hover:text-crimson shrink-0';
        delBtn.textContent = '✕';
        topRow.appendChild(delBtn);
      }

      item.appendChild(topRow);
      item.appendChild(buildReactionPills(comment._id, comment.reactionCounts, true));
      repliesList.appendChild(item);
      return;
    }

    // Top-level comment
    const list = card.querySelector('[data-comments-list]');
    if (!list) return;
    const noComments = list.querySelector('[data-no-comments]');
    if (noComments) noComments.remove();

    const item = document.createElement('div');
    item.setAttribute('data-comment-item', comment._id);
    item.className = 'rounded-2xl aura-input px-3.5 py-2.5 text-xs space-y-2';

    const topRow = document.createElement('div');
    topRow.className = 'flex items-start justify-between gap-2';
    const left = document.createElement('div');
    left.className = 'min-w-0';
    const authorLink = document.createElement('a');
    authorLink.href = `/profile/${comment.author.username}`;
    authorLink.className = 'font-display font-bold text-white hover:text-lime transition mr-1.5';
    authorLink.textContent = comment.author.displayName || comment.author.username;
    const textSpan = document.createElement('span');
    textSpan.className = 'text-zinc-300 break-words';
    textSpan.textContent = comment.content;
    left.appendChild(authorLink);
    left.appendChild(textSpan);
    topRow.appendChild(left);

    if (window.AURA_CURRENT_USER_ID && comment.author._id === window.AURA_CURRENT_USER_ID) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.setAttribute('data-delete-comment', comment._id);
      delBtn.className = 'text-zinc-400 hover:text-crimson shrink-0';
      delBtn.textContent = '✕';
      topRow.appendChild(delBtn);
    }

    const pillsRow = buildReactionPills(comment._id, comment.reactionCounts, false);
    if (window.AURA_CURRENT_USER_ID) {
      const replyBtn = document.createElement('button');
      replyBtn.type = 'button';
      replyBtn.setAttribute('data-reply-btn', comment._id);
      replyBtn.className = 'ml-auto text-[11px] font-display font-bold text-zinc-400 hover:text-lime transition px-2 py-0.5';
      replyBtn.textContent = '↩ Reply';
      pillsRow.appendChild(replyBtn);
    }

    item.appendChild(topRow);
    item.appendChild(pillsRow);

    if (window.AURA_CURRENT_USER_ID) {
      const replyForm = document.createElement('form');
      replyForm.setAttribute('data-reply-form', comment._id);
      replyForm.setAttribute('data-post-id', postId);
      replyForm.className = 'hidden flex items-center gap-2 pt-1';
      replyForm.innerHTML = `<input type="text" name="content" required maxlength="300" placeholder="Reply to @${comment.author.username}..." class="flex-1 aura-input rounded-full px-3 py-1.5 text-[11px] focus:outline-none focus:ring-2 focus:ring-teal-400" /><button type="submit" class="px-3 py-1.5 rounded-full bg-slate-900 dark:bg-teal-500 text-white font-display font-bold text-[11px]">Send</button>`;
      item.appendChild(replyForm);
    }

    const repliesContainer = document.createElement('div');
    repliesContainer.setAttribute('data-replies-list', comment._id);
    repliesContainer.className = 'space-y-1.5 pl-3 border-l-2 border-borderline hidden';
    item.appendChild(repliesContainer);

    list.appendChild(item);
    list.scrollTop = list.scrollHeight;
  }

  function updateUnreadDmBadges(count) {
    document.querySelectorAll('[data-unread-dm-badge]').forEach((badge) => {
      badge.textContent = count;
      if (count > 0) {
        badge.classList.remove('hidden');
        badge.classList.add('flex');
      } else {
        badge.classList.add('hidden');
        badge.classList.remove('flex');
      }
    });
  }

  // --- Mog Modal Form Handlers ---
  const mogModal = document.getElementById('mog-modal');
  const closeMogBtn = document.getElementById('close-mog-modal');
  const cancelMogBtn = document.getElementById('cancel-mog-btn');
  const mogForm = document.getElementById('mog-form');

  function closeMogModal() {
    if (!mogModal) return;
    mogModal.classList.add('hidden');
    mogModal.classList.remove('flex');
  }

  if (closeMogBtn) closeMogBtn.addEventListener('click', closeMogModal);
  if (cancelMogBtn) cancelMogBtn.addEventListener('click', closeMogModal);

  if (mogForm) {
    mogForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const postId = document.getElementById('mog-target-post-id').value;
      const formData = new FormData(mogForm);
      const data = await apiRequest(`/api/posts/${postId}/mog`, {
        method: 'POST',
        body: formData,
      });
      if (!data) return;
      closeMogModal();
      showToast('🗿 Mog Battle launched! Reloading...', 'lime');
      setTimeout(() => window.location.reload(), 500);
    });
  }

  // --- Socket.io Real-Time Listeners ---
  if (socket) {
    socket.on('post:clocked', (payload) => {
      updateClockDOM(payload.postId, payload.clockedCount, payload.deepClockedCount);
    });

    socket.on('post:bars', (payload) => {
      updateBarsDOM(payload.postId, payload.barsCount, payload.isCertifiedBars);
    });

    socket.on('post:slaps', (payload) => {
      updateSlapsDOM(payload.postId, payload.slapsCount, payload.isCertifiedSlaps);
    });

    socket.on('post:cookUpdated', (payload) => {
      updateCookDOM(payload.postId, payload);
    });

    socket.on('post:deleted', (payload) => {
      const card = document.querySelector(`[data-post-card="${payload.postId}"]`);
      if (card) card.remove();
    });

    socket.on('mog:voted', (payload) => {
      updateMogVoteDOM(payload.mogId, payload);
    });

    socket.on('mog:resolved', (payload) => {
      updateMogResolvedDOM(payload.mogId, payload);
    });

    socket.on('aura:userUpdated', (payload) => {
      document.querySelectorAll(`[data-current-user-aura="${payload.userId}"]`).forEach((el) => {
        animateCount(el, payload.auraPoints);
      });
      document.querySelectorAll(`[data-current-user-tier="${payload.userId}"]`).forEach((el) => {
        el.textContent = payload.auraTier;
      });
      document.querySelectorAll(`[data-author-aura="${payload.userId}"]`).forEach((el) => {
        el.textContent = `${payload.auraPoints} Aura • ${payload.auraTier}`;
      });
    });

    socket.on('leaderboard:update', (farmers) => {
      const container = document.getElementById('live-leaderboard');
      if (!container || !Array.isArray(farmers)) return;

      container.innerHTML = farmers
        .map((farmer, idx) => {
          const safeName = farmer.displayName || farmer.username || 'Anon';
          const safeTier = farmer.auraTier || 'Side Character';
          const rankColor =
            idx === 0 ? 'text-amber' : idx === 1 ? 'text-zinc-300' : idx === 2 ? 'text-orange-400' : 'text-zinc-500';
          const scoreColor = (farmer.auraPoints || 0) < 0 ? 'text-crimson' : 'text-lime';
          return `
            <a href="/profile/${farmer.username}" class="flex items-center justify-between p-2.5 rounded-xl bg-obsidian/70 border border-borderline/80 hover:border-lime/40 hover:translate-x-0.5 transition group">
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="font-display font-bold text-xs w-5 text-center ${rankColor}">#${idx + 1}</span>
                <div class="min-w-0">
                  <div class="text-xs font-bold text-white truncate group-hover:text-lime transition">${safeName}</div>
                  <div class="text-[10px] text-zinc-500 truncate">${safeTier}</div>
                </div>
              </div>
              <div class="font-display font-bold text-xs ${scoreColor} shrink-0 ml-2">${farmer.auraPoints}</div>
            </a>
          `;
        })
        .join('');
    });
  }

  initComposerEnhancements();
  initClockItButtons();

  // --- Direct Messages ---
  const dmForm = document.getElementById('dm-form');
  const dmInput = document.getElementById('dm-input');
  const dmThread = document.getElementById('dm-thread');

  function appendDmBubble(msg, isMine) {
    if (!dmThread) return;
    const emptyNotice = dmThread.querySelector('.text-center');
    if (emptyNotice) emptyNotice.remove();

    const row = document.createElement('div');
    row.className = `flex ${isMine ? 'justify-end' : 'justify-start'}`;
    const bubble = document.createElement('div');
    bubble.className = `max-w-[78%] rounded-2xl px-4 py-2.5 text-sm ${
      isMine ? 'bg-slate-900 dark:bg-teal-500 text-white rounded-br-sm' : 'aura-pill-btn rounded-bl-sm'
    }`;
    bubble.textContent = msg.content;
    row.appendChild(bubble);
    dmThread.appendChild(row);
    dmThread.scrollTop = dmThread.scrollHeight;
  }

  if (dmThread) {
    dmThread.scrollTop = dmThread.scrollHeight;
  }

  if (dmForm && dmInput) {
    dmForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const recipientId = dmForm.getAttribute('data-dm-recipient');
      const content = dmInput.value.trim();
      if (!content) return;

      dmInput.value = '';
      const data = await apiRequest(`/api/messages/${recipientId}`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      });
      if (data && data.message) {
        appendDmBubble(data.message, true);
      }
    });
  }

  if (socket) {
    socket.on('post:commented', (payload) => {
      appendCommentDOM(payload.postId, payload.comment, payload.commentsCount);
    });

    socket.on('post:commentDeleted', (payload) => {
      const item = document.querySelector(`[data-comment-item="${payload.commentId}"]`);
      if (item) item.remove();
      const card = document.querySelector(`[data-post-card="${payload.postId}"]`);
      if (card) animateCount(card.querySelector('[data-comments-count]'), payload.commentsCount);
    });

    socket.on('post:commentReacted', (payload) => {
      updateCommentReactionsDOM(payload.commentId, payload.reactionCounts);
    });

    socket.on('dm:new', async (payload) => {
      const myId = window.AURA_CURRENT_USER_ID;
      if (!myId || payload.senderId === myId) return;
      if (payload.recipientId !== myId) return;

      triggerHaptic([90, 45, 110, 45, 90]);

      const activePeerId = dmThread ? dmThread.getAttribute('data-dm-peer') : null;
      if (activePeerId && activePeerId === payload.senderId) {
        appendDmBubble(payload, false);
        const readRes = await apiRequest(`/api/messages/${payload.senderId}/read`, { method: 'POST' });
        if (readRes && typeof readRes.unreadSendersCount === 'number') {
          updateUnreadDmBadges(readRes.unreadSendersCount);
        }
      } else {
        if (typeof payload.recipientUnreadSendersCount === 'number') {
          updateUnreadDmBadges(payload.recipientUnreadSendersCount);
        }
        showToast(`💬 New message from ${payload.senderName}`, 'lime');
      }
    });
  }

  // --- Edit Profile Modal & Avatar Preview ---
  const editProfileModal = document.getElementById('edit-profile-modal');
  const openEditProfileBtn = document.getElementById('open-edit-profile-btn');
  const closeEditProfileBtn = document.getElementById('close-edit-profile-btn');
  const cancelEditProfileBtn = document.getElementById('cancel-edit-profile-btn');
  const editAvatarInput = document.getElementById('edit-avatar-input');
  const editAvatarPreview = document.getElementById('edit-avatar-preview');
  const editAvatarFallback = document.getElementById('edit-avatar-fallback');

  function closeEditModal() {
    if (!editProfileModal) return;
    editProfileModal.classList.add('hidden');
    editProfileModal.classList.remove('flex');
  }

  if (openEditProfileBtn && editProfileModal) {
    openEditProfileBtn.addEventListener('click', () => {
      editProfileModal.classList.remove('hidden');
      editProfileModal.classList.add('flex');
    });
  }
  if (closeEditProfileBtn) closeEditProfileBtn.addEventListener('click', closeEditModal);
  if (cancelEditProfileBtn) cancelEditProfileBtn.addEventListener('click', closeEditModal);

  if (editAvatarInput && editAvatarPreview) {
    editAvatarInput.addEventListener('change', () => {
      const file = editAvatarInput.files && editAvatarInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        editAvatarPreview.src = ev.target.result;
        editAvatarPreview.classList.remove('hidden');
        if (editAvatarFallback) editAvatarFallback.classList.add('hidden');
      };
      reader.readAsDataURL(file);
    });
  }
})();
