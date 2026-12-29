<script setup lang="ts"></script>

<template>
  <main
    class="flex h-full w-full flex-col items-center justify-center gap-4 bg-neutral-bg px-6 text-center text-black"
  >
    <h1 class="text-2xl font-semibold">Page not found</h1>
    <p class="text-sm text-neutral-600">
      This address does not exist, or it was moved.
    </p>
    <nav class="mt-2 flex gap-6 text-sm font-medium text-primary-base">
      <RouterLink to="/app/chats" class="hover:underline pointer-coarse:px-1 pointer-coarse:py-3">
        Open your chats
      </RouterLink>
      <RouterLink to="/" class="hover:underline pointer-coarse:px-1 pointer-coarse:py-3">Home</RouterLink>
    </nav>
  </main>
</template>
