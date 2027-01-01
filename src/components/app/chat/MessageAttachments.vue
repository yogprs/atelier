<script setup lang="ts">
import type { AttachmentFile, MessageType } from "@/types/chatMessage";
import { Icon } from "@iconify/vue";
import { Image } from "primevue";
import { unblockBodyScroll } from "primevue/utils";
import { computed, onBeforeUnmount, ref } from "vue";
import photoUnavailable from "@/assets/images/photo-unavailable.svg";

const props = defineProps<{
  attachments: string[];
  type: MessageType;
  /** The names and types, in the order of `attachments`. */
  files?: AttachmentFile[];
  /** Sent by the current user, so shown on the dark bubble. */
  own: boolean;
}>();

const PREVIEW_COUNT = 4;
const IMAGE_EXTENSION = /^(avif|bmp|gif|heic|heif|jfif|jpe?g|png|svg|webp)$/i;

const showAll = ref<boolean>(false);
/** The links that did not load. A signed link stops working after a day. */
const failedUrls = ref<string[]>([]);

/** Without a type or name, the kind of file comes from the link. */
const items = computed(() =>
  props.attachments.map((url, index) => {
    const file = props.files?.[index];
    const path = file?.name || url.split(/[?#]/)[0];
    const extension = /\.([a-z0-9]{1,10})$/i.exec(path)?.[1] ?? "";
    const isImage = file?.type
      ? file.type.startsWith("image/")
      : props.type === "image" ||
        (props.type === "mixed" && IMAGE_EXTENSION.test(extension));
    const label =
      extension && extension.toLowerCase() !== "bin"
        ? `${extension.toUpperCase()} file`
        : "File";

    return { url, isImage, name: file?.name || label };
  }),
);
const images = computed(() => items.value.filter((item) => item.isImage));
const documents = computed(() => items.value.filter((item) => !item.isImage));
const visibleImages = computed(() =>
  showAll.value ? images.value : images.value.slice(0, PREVIEW_COUNT),
);
const hiddenCount = computed(
  () => images.value.length - visibleImages.value.length,
);

// An open photo locks the page, and forgets to unlock it when the message is deleted.
const isPhotoOpen = ref<boolean>(false);
onBeforeUnmount(() => {
  if (isPhotoOpen.value) unblockBodyScroll();
});
</script>

<template>
  <div class="py-2 flex flex-col gap-1">
    <div
      v-if="images.length > 0"
      :class="`${images.length > 1 ? 'grid grid-cols-2' : 'grid grid-cols-1'} w-fit gap-1 rounded-xl overflow-hidden relative`"
    >
      <div
        v-for="image in visibleImages"
        :key="image.url"
        :class="`${images.length > 1 ? 'w-25! h-25! rounded-lg!' : 'w-45! h-45! rounded-xl!'}`"
      >
        <img
          v-if="failedUrls.includes(image.url)"
          :src="photoUnavailable"
          alt="Photo unavailable"
          title="Photo unavailable"
          class="w-full h-full object-cover"
        />
        <Image
          v-else
          :src="image.url"
          alt="Photo"
          preview
          :pt="{
            root: {
              class: 'w-full h-full',
            },
            image: {
              class: 'w-full h-full object-cover',
            },
          }"
          @error="failedUrls.push(image.url)"
          @show="isPhotoOpen = true"
          @hide="isPhotoOpen = false"
        />
      </div>
      <button
        v-if="hiddenCount > 0"
        type="button"
        :aria-label="`Show ${hiddenCount} more photos`"
        class="absolute right-0 bottom-0 w-25 h-25 rounded-lg flex flex-col justify-center items-center bg-[#00000080] cursor-pointer"
        @click="showAll = true"
      >
        <span class="text-sm font-semibold text-white">
          + {{ hiddenCount }}
        </span>
      </button>
    </div>

    <a
      v-for="document in documents"
      :key="document.url"
      :href="document.url"
      target="_blank"
      rel="noopener noreferrer"
      :class="`flex items-center gap-2 text-xs pointer-coarse:min-h-11 pointer-coarse:text-sm hover:underline ${own ? 'text-white' : 'text-primary-base'}`"
    >
      <Icon icon="mdi:file-outline" class="size-5 shrink-0" />
      <span class="truncate">{{ document.name }}</span>
    </a>
  </div>
</template>
