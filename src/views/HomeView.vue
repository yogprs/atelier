<script setup lang="ts">
import { useRouter } from "vue-router";
import { Icon } from "@iconify/vue";
import { onMounted, onUnmounted, ref } from "vue";
import gsap from "gsap";
import Lenis from "lenis";

const router = useRouter();
const scrollWrapper = ref<HTMLElement | null>(null);
let lenis: Lenis;

const navigateToLogin = () => {
  router.push("/auth/login");
};

const navigateToRegister = () => {
  router.push("/auth/register");
};

const scrollTo = (target: string) => {
  const el = scrollWrapper.value?.querySelector(target) as HTMLElement | null;
  if (!el) return;
  if (lenis) {
    lenis.scrollTo(el);
    return;
  }
  el.scrollIntoView({ behavior: "smooth" });
};

const navLinks = [
  { label: "Features", target: "#features" },
  { label: "Principle", target: "#about" },
  { label: "Pricing", target: "#pricing" },
];

const heroNotes = [
  "Encrypted in transit",
  "No algorithms",
  "Web & Android",
];

const features = [
  {
    index: "01",
    icon: "lucide:zap",
    title: "Instant by design",
    body: "Messages arrive the moment you press send. No spinners, no waiting, no friction between a thought and the conversation.",
  },
  {
    index: "02",
    icon: "lucide:shield-check",
    title: "Private by default",
    body: "Every connection is encrypted, you choose who is in your groups, and you can block anyone who should not reach you.",
  },
  {
    index: "03",
    icon: "lucide:layers",
    title: "A calmer interface",
    body: "Tonal layers, generous space, and zero clutter. The interface steps back so the conversation can lead.",
  },
  {
    index: "04",
    icon: "lucide:smartphone",
    title: "Everywhere you are",
    body: "A considered experience on the web and Android, with your conversations always within reach.",
  },
];

const pricingPlans = [
  {
    name: "Free",
    price: "$0",
    period: "/month",
    description: "Perfect for individuals and small groups getting started.",
    features: [
      "1-on-1 Messaging",
      "Up to 5 Group Chats",
      "30-day Message History",
      "Standard Support",
    ],
    buttonText: "Get Started",
    popular: false,
  },
  {
    name: "MBG",
    price: "$9.99",
    period: "/month",
    description: "Ideal for growing teams needing advanced collaboration.",
    features: [
      "Unlimited Group Chats",
      "Unlimited Message History",
      "Voice & Video Calls",
      "Priority Email Support",
      "File Sharing up to 1GB",
    ],
    buttonText: "Upgrade to MBG",
    popular: true,
  },
  {
    name: "Premium",
    price: "$19.99",
    period: "/month",
    description: "For enterprises demanding maximum performance and security.",
    features: [
      "Everything in MBG",
      "AI Smart Assistant",
      "Custom Integrations",
      "24/7 Dedicated Support",
      "Unlimited File Sharing",
    ],
    buttonText: "Go Premium",
    popular: false,
  },
];

const footerGroups = [
  {
    title: "Product",
    links: [
      { label: "Features", target: "#features" },
      { label: "Pricing", target: "#pricing" },
      { label: "Download", target: "#top" },
      { label: "Changelog", target: "#top" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", target: "#about" },
      { label: "Careers", target: "#top" },
      { label: "Journal", target: "#top" },
      { label: "Contact", target: "#top" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy Policy", target: "#top" },
      { label: "Terms of Service", target: "#top" },
      { label: "Cookie Policy", target: "#top" },
    ],
  },
];

const socials = [
  { icon: "lucide:twitter", label: "Twitter" },
  { icon: "lucide:github", label: "GitHub" },
  { icon: "lucide:linkedin", label: "LinkedIn" },
];

onMounted(() => {
  // Smooth scrolling inside the landing wrapper
  if (scrollWrapper.value) {
    lenis = new Lenis({
      wrapper: scrollWrapper.value,
      content: scrollWrapper.value.firstElementChild as HTMLElement,
      autoRaf: true,
    });
  }

  const tl = gsap.timeline();
  tl.from(".gsap-eyebrow", {
    y: 16,
    opacity: 0,
    duration: 0.5,
    ease: "power3.out",
  })
    .from(
      ".gsap-title",
      { y: 28, opacity: 0, duration: 0.8, ease: "power3.out" },
      "-=0.3",
    )
    .from(
      ".gsap-desc",
      { y: 18, opacity: 0, duration: 0.6, ease: "power3.out" },
      "-=0.5",
    )
    .from(
      ".gsap-cta",
      { y: 16, opacity: 0, duration: 0.5, stagger: 0.08, ease: "power3.out" },
      "-=0.35",
    )
    .from(
      ".gsap-mockup",
      { y: 36, opacity: 0, duration: 0.9, ease: "power4.out" },
      "-=0.5",
    );
});

onUnmounted(() => {
  if (lenis) {
    lenis.destroy();
  }
});
</script>

<template>
  <div
    ref="scrollWrapper"
    class="w-full h-full overflow-y-auto overflow-x-hidden bg-surface text-on-surface font-body antialiased [color-scheme:light] selection:bg-vault selection:text-white relative"
  >
    <div class="h-full flex flex-col relative">
      <!-- Navigation -->
      <header class="sticky top-0 z-50">
        <div class="bg-surface-lowest/75 backdrop-blur-[20px]">
          <div
            class="max-w-[1180px] mx-auto px-6 md:px-10 h-20 flex items-center justify-between"
          >
            <a
              href="#top"
              class="flex items-center gap-3 pointer-coarse:min-h-11"
              @click.prevent="scrollTo('#top')"
            >
              <span
                class="w-10 h-10 rounded-xl bg-linear-to-br from-vault to-vault-soft grid place-items-center"
              >
                <Icon
                  icon="lucide:message-square-dashed"
                  class="text-white text-xl"
                />
              </span>
              <span
                class="font-display text-xl font-bold tracking-[-0.02em] text-on-surface"
                >Atelier</span
              >
            </a>

            <nav class="hidden md:flex items-center gap-9">
              <a
                v-for="link in navLinks"
                :key="link.label"
                :href="link.target"
                class="pointer-coarse:py-3 text-[13px] font-medium uppercase tracking-[0.08em] text-on-surface-variant transition-colors hover:text-on-surface"
                @click.prevent="scrollTo(link.target)"
                >{{ link.label }}</a
              >
            </nav>

            <div class="flex items-center gap-5 pointer-coarse:gap-3">
              <button
                type="button"
                class="pointer-coarse:min-h-11 pointer-coarse:px-2 text-sm font-medium text-on-surface-variant transition-colors hover:text-on-surface"
                @click="navigateToLogin"
              >
                Log in
              </button>
              <button
                type="button"
                class="rounded-full bg-linear-to-br from-vault to-vault-soft px-5 py-2.5 pointer-coarse:min-h-11 text-sm font-semibold text-white transition hover:brightness-110"
                @click="navigateToRegister"
              >
                Sign up
              </button>
            </div>
          </div>
        </div>
      </header>

      <!-- Hero -->
      <section id="top" class="relative">
        <div
          class="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_85%_0%,rgba(0,11,96,0.05),transparent_70%)]"
        ></div>

        <div
          class="relative max-w-[1180px] mx-auto px-6 md:px-10 pt-16 md:pt-24 pb-20 md:pb-28"
        >
          <div class="grid lg:grid-cols-12 gap-14 lg:gap-10 items-center">
            <div class="lg:col-span-6">
              <div class="gsap-eyebrow flex items-center gap-3">
                <span class="h-px w-8 bg-vault"></span>
                <span
                  class="text-[11px] font-semibold uppercase tracking-[0.24em] text-on-surface-variant"
                  >The digital atelier</span
                >
              </div>

              <h1
                class="gsap-title font-display mt-7 text-4xl sm:text-[3.4rem] lg:text-[4.4rem] leading-[0.95] tracking-[-0.035em] font-extrabold text-on-surface"
              >
                Conversation,<br />
                <span class="text-vault">composed.</span>
              </h1>

              <p
                class="gsap-desc mt-8 max-w-md text-[1.0625rem] leading-relaxed text-on-surface-variant"
              >
                Atelier is a calm, considered space where teams, studios, and
                communities talk without the noise.
              </p>

              <div
                class="gsap-cta mt-10 flex flex-col sm:flex-row sm:items-center gap-3"
              >
                <button
                  type="button"
                  class="rounded-full bg-linear-to-br from-vault to-vault-soft px-7 py-3.5 text-sm font-semibold text-white transition hover:brightness-110"
                  @click="navigateToRegister"
                >
                  Create your account
                </button>
                <button
                  type="button"
                  class="inline-flex items-center justify-center gap-2 rounded-full bg-surface-low px-7 py-3.5 text-sm font-semibold text-on-surface transition hover:bg-surface-high"
                >
                  <Icon icon="mdi:android" class="text-lg" />
                  Download for Android
                </button>
              </div>

              <div class="mt-12 flex flex-wrap items-center gap-x-8 gap-y-3">
                <span
                  v-for="note in heroNotes"
                  :key="note"
                  class="text-[11px] font-medium uppercase tracking-[0.16em] text-on-surface-variant/70"
                  >{{ note }}</span
                >
              </div>
            </div>

            <!-- App preview -->
            <div class="lg:col-span-6">
              <div class="gsap-mockup relative" aria-hidden="true">
                <div class="rounded-[2rem] bg-surface-low p-2.5 sm:p-3">
                  <div
                    class="rounded-[1.6rem] bg-surface-lowest p-5 sm:p-6 shadow-[0_50px_90px_-50px_rgba(0,11,96,0.45)]"
                  >
                    <div class="flex items-center justify-between">
                      <div class="flex items-center gap-2.5">
                        <span
                          class="grid h-8 w-8 place-items-center rounded-lg bg-vault"
                        >
                          <Icon
                            icon="lucide:message-square-dashed"
                            class="text-sm text-white"
                          />
                        </span>
                        <div>
                          <p
                            class="font-display text-sm font-bold leading-none text-on-surface"
                          >
                            Atelier
                          </p>
                          <p
                            class="mt-1 text-[10px] uppercase tracking-[0.14em] text-on-surface-variant/60"
                          >
                            Studio
                          </p>
                        </div>
                      </div>
                      <div class="flex items-center gap-2">
                        <span
                          class="grid h-8 w-8 place-items-center rounded-full bg-surface-low text-on-surface-variant"
                        >
                          <Icon icon="lucide:search" class="text-sm" />
                        </span>
                        <span
                          class="grid h-8 w-8 place-items-center rounded-full bg-vault text-[10px] font-bold text-white"
                          >ER</span
                        >
                      </div>
                    </div>

                    <div class="mt-5 grid grid-cols-[52px_1fr] gap-3">
                      <div class="flex flex-col items-center gap-2.5">
                        <span
                          class="grid h-10 w-10 place-items-center rounded-xl bg-surface-low text-[10px] font-bold text-on-surface-variant"
                          >ST</span
                        >
                        <span
                          class="grid h-10 w-10 place-items-center rounded-xl bg-vault text-[10px] font-bold text-white"
                          >ER</span
                        >
                        <span
                          class="grid h-10 w-10 place-items-center rounded-xl bg-surface-low text-[10px] font-bold text-on-surface-variant"
                          >JM</span
                        >
                        <span
                          class="grid h-10 w-10 place-items-center rounded-xl bg-surface-low text-[10px] font-bold text-on-surface-variant"
                          >AS</span
                        >
                        <span
                          class="mt-1 grid h-10 w-10 place-items-center rounded-xl bg-surface-low text-on-surface-variant"
                        >
                          <Icon icon="lucide:plus" class="text-sm" />
                        </span>
                      </div>

                      <div class="flex flex-col gap-3">
                        <div
                          class="max-w-[85%] rounded-2xl rounded-tl-md bg-surface-low px-3.5 py-2.5"
                        >
                          <p class="text-[11px] leading-relaxed text-on-surface">
                            The press kit is ready. Want the link before it goes
                            out?
                          </p>
                        </div>
                        <div
                          class="ml-auto max-w-[85%] rounded-2xl rounded-tr-md bg-vault px-3.5 py-2.5"
                        >
                          <p class="text-[11px] leading-relaxed text-white">
                            Sending it to the team now — this feels right.
                          </p>
                        </div>
                        <div
                          class="flex items-center gap-2.5 rounded-xl bg-surface-low px-3 py-2.5"
                        >
                          <span
                            class="grid h-8 w-8 place-items-center rounded-lg bg-surface-lowest text-vault"
                          >
                            <Icon icon="lucide:file-text" class="text-sm" />
                          </span>
                          <div>
                            <p class="text-[10px] font-semibold text-on-surface">
                              Brand guidelines
                            </p>
                            <p class="text-[9px] text-on-surface-variant/70">
                              PDF · 2.4 MB
                            </p>
                          </div>
                        </div>
                        <div
                          class="mt-1 flex items-center gap-2 rounded-full bg-surface-low px-4 py-2.5"
                        >
                          <span class="text-[10px] text-on-surface-variant/60"
                            >Write a message…</span
                          >
                          <span
                            class="ml-auto grid h-7 w-7 place-items-center rounded-full bg-vault text-white"
                          >
                            <Icon icon="lucide:arrow-up" class="text-xs" />
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div
                  class="absolute -left-3 bottom-10 hidden sm:flex items-center gap-3 rounded-2xl bg-white/80 px-4 py-3 shadow-[0_30px_60px_-30px_rgba(0,11,96,0.45)] backdrop-blur-[20px]"
                >
                  <span
                    class="grid h-9 w-9 place-items-center rounded-xl bg-vault/5 text-vault"
                  >
                    <Icon icon="lucide:lock" class="text-base" />
                  </span>
                  <div>
                    <p class="text-[11px] font-semibold text-on-surface">
                      Encrypted in transit
                    </p>
                    <p class="text-[10px] text-on-surface-variant">
                      On every connection
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Features -->
      <section id="features" class="bg-surface-low py-24 md:py-32">
        <div class="max-w-[1180px] mx-auto px-6 md:px-10">
          <div class="grid lg:grid-cols-12 gap-12 lg:gap-16">
            <div class="lg:col-span-4 lg:sticky lg:top-28 self-start">
              <div class="flex items-center gap-3">
                <span class="h-px w-8 bg-vault"></span>
                <span
                  class="text-[11px] font-semibold uppercase tracking-[0.24em] text-on-surface-variant"
                  >Why Atelier</span
                >
              </div>
              <h2
                class="font-display mt-6 text-4xl md:text-5xl leading-[1.02] tracking-[-0.03em] font-extrabold text-on-surface"
              >
                Nothing extra.<br />Everything essential.
              </h2>
              <p class="mt-6 text-[0.95rem] leading-relaxed text-on-surface-variant">
                Every detail is there for a reason — from the speed of a
                message to the quietness of the interface.
              </p>
            </div>

            <div class="lg:col-span-8 grid sm:grid-cols-2 gap-4">
              <article
                v-for="feature in features"
                :key="feature.index"
                class="rounded-[1.5rem] border-[1.5px] border-vault/20 bg-surface-lowest p-7 md:p-8 transition-transform duration-300 hover:-translate-y-1"
              >
                <div class="flex items-start justify-between">
                  <span
                    class="grid h-12 w-12 place-items-center rounded-2xl bg-vault/5 text-vault"
                  >
                    <Icon :icon="feature.icon" class="text-xl" />
                  </span>
                  <span
                    class="font-display text-xs font-semibold tracking-[0.18em] text-on-surface-variant/40"
                    >{{ feature.index }}</span
                  >
                </div>
                <h3
                  class="font-display mt-7 text-xl font-bold tracking-[-0.01em] text-on-surface"
                >
                  {{ feature.title }}
                </h3>
                <p class="mt-3 text-sm leading-relaxed text-on-surface-variant">
                  {{ feature.body }}
                </p>
              </article>
            </div>
          </div>
        </div>
      </section>

      <!-- Principle -->
      <section id="about" class="bg-surface py-24 md:py-32">
        <div class="max-w-[980px] mx-auto px-6 md:px-10 text-center">
          <div class="flex items-center justify-center gap-3">
            <span class="h-px w-8 bg-vault"></span>
            <span
              class="text-[11px] font-semibold uppercase tracking-[0.24em] text-on-surface-variant"
              >The atelier principle</span
            >
            <span class="h-px w-8 bg-vault"></span>
          </div>
          <blockquote
            class="font-display mt-9 text-3xl md:text-5xl leading-[1.12] tracking-[-0.03em] font-semibold text-on-surface"
          >
            “A workspace should feel less like software, and more like a room
            you want to be in.”
          </blockquote>
          <p class="mt-8 text-sm text-on-surface-variant">
            The Atelier design notes
          </p>
        </div>
      </section>

      <!-- Pricing -->
      <section id="pricing" class="py-24 md:py-32">
        <div class="max-w-[1180px] mx-auto px-6 md:px-10">
          <div class="grid lg:grid-cols-12 gap-8 items-end">
            <div class="lg:col-span-7">
              <div class="flex items-center gap-3">
                <span class="h-px w-8 bg-vault"></span>
                <span
                  class="text-[11px] font-semibold uppercase tracking-[0.24em] text-on-surface-variant"
                  >Membership</span
                >
              </div>
              <h2
                class="font-display mt-6 text-4xl md:text-5xl leading-[1.02] tracking-[-0.03em] font-extrabold text-on-surface"
              >
                Three ways to belong.
              </h2>
            </div>
            <p
              class="lg:col-span-5 text-[0.95rem] leading-relaxed text-on-surface-variant lg:pb-2"
            >
              Simple, transparent pricing that scales with your practice. No
              hidden fees, no surprises.
            </p>
          </div>

          <div class="mt-14 grid md:grid-cols-3 gap-4 items-stretch">
            <article
              v-for="plan in pricingPlans"
              :key="plan.name"
              class="flex flex-col rounded-[1.75rem] p-8 md:max-lg:p-6 transition-transform duration-300 hover:-translate-y-1"
              :class="
                plan.popular
                  ? 'border-[1.5px] border-white/20 bg-linear-to-br from-vault to-vault-soft text-white shadow-[0_40px_80px_-40px_rgba(0,11,96,0.6)]'
                  : 'border-[1.5px] border-vault/20 bg-surface-lowest'
              "
            >
              <div class="flex items-center justify-between">
                <h3
                  class="font-display text-xl font-bold tracking-[-0.01em]"
                  :class="plan.popular ? 'text-white' : 'text-on-surface'"
                >
                  {{ plan.name }}
                </h3>
                <span
                  v-if="plan.popular"
                  class="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/60"
                >
                  <span class="h-1.5 w-1.5 rounded-full bg-white/80"></span>
                  Most chosen
                </span>
              </div>

              <p
                class="mt-3 min-h-10 text-sm leading-relaxed"
                :class="
                  plan.popular ? 'text-white/65' : 'text-on-surface-variant'
                "
              >
                {{ plan.description }}
              </p>

              <div class="mt-7 flex items-end gap-1">
                <span
                  class="font-display text-5xl md:max-lg:text-4xl font-extrabold tracking-[-0.04em]"
                  :class="plan.popular ? 'text-white' : 'text-on-surface'"
                  >{{ plan.price }}</span
                >
                <span
                  class="mb-1.5 text-sm"
                  :class="
                    plan.popular ? 'text-white/60' : 'text-on-surface-variant'
                  "
                  >{{ plan.period }}</span
                >
              </div>

              <ul class="mt-8 flex flex-1 flex-col gap-3.5">
                <li
                  v-for="(feature, idx) in plan.features"
                  :key="idx"
                  class="flex items-start gap-3"
                >
                  <Icon
                    icon="lucide:check"
                    class="mt-0.5 shrink-0 text-sm"
                    :class="plan.popular ? 'text-white/70' : 'text-vault'"
                  />
                  <span
                    class="text-sm leading-relaxed"
                    :class="
                      plan.popular ? 'text-white/85' : 'text-on-surface-variant'
                    "
                    >{{ feature }}</span
                  >
                </li>
              </ul>

              <button
                type="button"
                class="mt-9 w-full rounded-full px-6 py-3.5 text-sm font-semibold transition"
                :class="
                  plan.popular
                    ? 'bg-white text-vault hover:bg-white/90'
                    : plan.name === 'Free'
                      ? 'bg-surface-low text-on-surface hover:bg-surface-high'
                      : 'bg-linear-to-br from-vault to-vault-soft text-white hover:brightness-110'
                "
                @click="navigateToRegister"
              >
                {{ plan.buttonText }}
              </button>
            </article>
          </div>

          <p class="mt-10 text-center text-xs text-on-surface-variant/70">
            All plans use encrypted connections. Cancel anytime.
          </p>
        </div>
      </section>

      <!-- Invitation -->
      <section class="pb-24 md:pb-32">
        <div class="max-w-[1180px] mx-auto px-6 md:px-10">
          <div
            class="relative overflow-hidden rounded-[2.25rem] bg-linear-to-br from-vault to-vault-soft px-8 md:px-20 py-16 md:py-24 text-center"
          >
            <div
              class="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_120%_at_50%_0%,rgba(255,255,255,0.14),transparent_60%)]"
            ></div>
            <div class="relative">
              <p
                class="text-[11px] font-semibold uppercase tracking-[0.24em] text-white/50"
              >
                An invitation
              </p>
              <h2
                class="font-display mt-6 text-4xl md:text-6xl leading-[1.02] tracking-[-0.03em] font-extrabold text-white"
              >
                Begin your atelier.
              </h2>
              <p
                class="mx-auto mt-6 max-w-xl text-[0.95rem] leading-relaxed text-white/70"
              >
                Join the teams and communities who chose a quieter, more
                considered way to talk.
              </p>
              <button
                type="button"
                class="mt-10 rounded-full bg-white px-8 py-4 text-sm font-semibold text-vault transition hover:bg-white/90"
                @click="navigateToRegister"
              >
                Create your free account
              </button>
              <p
                class="mt-5 text-[11px] uppercase tracking-[0.18em] text-white/40"
              >
                No credit card required
              </p>
            </div>
          </div>
        </div>
      </section>

      <!-- Footer -->
      <footer class="bg-surface-low pt-20 pb-10">
        <div class="max-w-[1180px] mx-auto px-6 md:px-10">
          <div class="grid gap-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <div>
              <div class="flex items-center gap-2.5">
                <span
                  class="grid h-9 w-9 place-items-center rounded-lg bg-linear-to-br from-vault to-vault-soft"
                >
                  <Icon
                    icon="lucide:message-square-dashed"
                    class="text-base text-white"
                  />
                </span>
                <span
                  class="font-display text-lg font-bold tracking-[-0.02em] text-on-surface"
                  >Atelier</span
                >
              </div>
              <p
                class="mt-5 max-w-xs text-sm leading-relaxed text-on-surface-variant"
              >
                A considered space for conversation. Built for teams, studios,
                and communities.
              </p>
              <div class="mt-6 flex gap-2.5">
                <a
                  v-for="social in socials"
                  :key="social.label"
                  href="#"
                  :aria-label="social.label"
                  class="touch-target grid h-10 w-10 place-items-center rounded-full bg-surface-lowest text-on-surface-variant transition-colors hover:text-vault"
                >
                  <Icon :icon="social.icon" class="text-base" />
                </a>
              </div>
            </div>

            <div v-for="group in footerGroups" :key="group.title">
              <h4
                class="text-[11px] font-semibold uppercase tracking-[0.18em] text-on-surface-variant/60"
              >
                {{ group.title }}
              </h4>
              <ul class="mt-5 space-y-3 pointer-coarse:mt-2 pointer-coarse:space-y-0">
                <li v-for="link in group.links" :key="link.label">
                  <a
                    :href="link.target"
                    class="text-sm text-on-surface-variant transition-colors hover:text-vault pointer-coarse:inline-block pointer-coarse:min-w-11 pointer-coarse:py-3"
                    @click.prevent="scrollTo(link.target)"
                    >{{ link.label }}</a
                  >
                </li>
              </ul>
            </div>
          </div>

          <div
            class="mt-16 flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
          >
            <p class="text-xs text-on-surface-variant/70">
              © 2026 Atelier, Inc. All rights reserved.
            </p>
            <div
              class="flex items-center gap-2 text-xs text-on-surface-variant/70"
            >
              <span class="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
              All systems operational
            </div>
          </div>
        </div>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.overflow-y-auto {
  scrollbar-width: thin;
  scrollbar-color: rgba(0, 11, 96, 0.25) transparent;
}
.overflow-y-auto::-webkit-scrollbar {
  width: 6px;
}
.overflow-y-auto::-webkit-scrollbar-track {
  background: transparent;
}
.overflow-y-auto::-webkit-scrollbar-thumb {
  background-color: rgba(0, 11, 96, 0.25);
  border-radius: 20px;
}
</style>
