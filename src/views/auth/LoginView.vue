<script setup lang="ts">
import { Form, type FormSubmitEvent } from "@primevue/forms";
import {
  Button,
  Card,
  Divider,
  InputGroup,
  InputGroupAddon,
  InputText,
  Message,
  Password,
  useToast,
} from "primevue";
import { reactive, ref } from "vue";
import { zodResolver } from "@primevue/forms/resolvers/zod";
import z from "@/lib/zod";
import { Icon } from "@iconify/vue";
import { useOAuthRedirect } from "@/composables/useOAuthRedirect";
import apiClient, { ApiError } from "@/lib/apiClient";
import { changeSession } from "@/services/auth/refreshService";
import { stoppedAccountText } from "@/services/auth/stoppedAccount";
import type { BodyLogin, WebSession } from "@/types/auth";
import { useAuthStore } from "@/stores/auth";
import { useRouter } from "vue-router";
import { useWebSocketStore } from "@/stores/websocket";

const toast = useToast();
const auth = useAuthStore();
const router = useRouter();
const websocket = useWebSocketStore();
const { redirectingTo, redirectTo } = useOAuthRedirect();

const submitting = ref(false);
/** Stays on the page, because it says until when. */
const stopped = ref<string | null>(null);

const initialValues = reactive({
  email: "",
  password: "",
});

const resolver = ref(
  zodResolver(
    z.object({
      email: z
        .email({
          error: "Invalid email address",
        })
        .min(1, {
          message: "Email is required.",
        }),
      // Length rules belong to registration. Accounts made in the mobile app
      // can have longer passwords.
      password: z.string().min(1, { message: "Password is required." }),
    }),
  ),
);

// const resolver = ({ values }) => {
//   const errors = {};

//   if (!values.username) {
//     errors.username = [{ message: "Username is required." }];
//   }

//   return {
//     values, // (Optional) Used to pass current form values to submit event.
//     errors,
//   };
// };

const onFormSubmit = async ({ valid, values }: FormSubmitEvent) => {
  if (!valid || submitting.value || redirectingTo.value) return;
  await handleLogin(values as BodyLogin);
};

const handleLogin = async (values: BodyLogin) => {
  submitting.value = true;
  stopped.value = null;
  try {
    const session = await changeSession((signal) =>
      apiClient.post<WebSession>("/users/login?platform=web", values, {
        skipAuth: true,
        signal,
      }),
    );

    if (!session?.user) {
      toast.add({
        severity: "error",
        summary: "Login Failed",
        life: 3000,
      });
      return;
    }

    await auth.login(session);

    toast.add({
      severity: "success",
      summary: "Login is successfully",
      detail: `Welcome back, Logged in as ${values?.email}`,
      life: 3000,
    });

    websocket.connect();

    await router.replace("/app/chats");
  } catch (e: unknown) {
    console.error(e);

    stopped.value = stoppedAccountText(e);
    if (stopped.value) return;

    let summary = "Login gagal. Coba lagi.";
    let detail: string | undefined;
    if (e instanceof ApiError) {
      if (e.status === 401) {
        // One message for unknown email and wrong password, so this form does
        // not reveal which emails are registered.
        if (/proses login/i.test(e.message)) {
          summary = "Login sedang diproses. Tunggu sebentar lalu coba lagi.";
        } else {
          summary = "Email atau password salah.";
          detail = "Pernah masuk lewat Google atau GitHub? Pakai tombol itu.";
        }
      } else if (e.status === 429) {
        const retryAfter = (e.body as { retry_after?: number } | null)
          ?.retry_after;
        summary = retryAfter
          ? `Terlalu banyak percobaan. Coba lagi dalam ${retryAfter} detik.`
          : "Terlalu banyak percobaan. Coba lagi sebentar.";
      } else if (e.status >= 500) {
        summary = "Server sedang bermasalah. Coba lagi sebentar.";
      } else {
        summary = e.message;
      }
    } else {
      summary = "Tidak bisa terhubung ke server. Coba lagi.";
    }

    toast.add({
      severity: "error",
      summary,
      detail,
      life: detail ? 8000 : 3000,
    });
  } finally {
    submitting.value = false;
  }
};
</script>

<template>
  <div class="w-full h-full overflow-y-auto">
    <div class="w-full grow flex items-center justify-center px-4 py-6 sm:py-12">
      <Card
        :pt="{
          root: {
            class:
              'relative !w-full !max-w-[440px] !bg-neutral-white !rounded-xl border-neutral-border border',
          },
        }"
      >
        <template #content>
          <div class="w-full h-full pt-4 sm:pt-8 sm:px-8">
            <div class="w-full flex flex-col gap-2 justify-center items-center">
              <h1 class="text-2xl font-bold text-black">Welcome Back</h1>
              <span class="text-sm font-normal text-black"
                >Log in to Atelier App.</span
              >
            </div>
            <Message v-if="stopped" severity="error" class="mt-4">
              {{ stopped }}
            </Message>
            <div class="py-2">
              <Form
                v-slot="$form"
                :initialValues
                :resolver
                @submit="onFormSubmit"
                class="flex flex-col gap-4 w-full"
              >
                <div class="flex flex-col gap-1">
                  <label class="text-black font-medium text-sm" for="email"
                    >Email</label
                  >
                  <InputGroup>
                    <InputGroupAddon
                      :pt="{
                        root: {
                          class: 'bg-neutral-inputBg! text-[#767586]!',
                        },
                      }"
                    >
                      <Icon icon="ic:outline-email" />
                    </InputGroupAddon>
                    <InputText
                      name="email"
                      type="email"
                      placeholder="name@gmail.com"
                      autocomplete="email"
                      size="small"
                      fluid
                      :pt="{
                        root: {
                          class:
                            'bg-neutral-inputBg! text-black! disabled:bg-secondary-light! disabled:border-neutral-border!',
                        },
                      }"
                    />
                  </InputGroup>
                  <Message
                    v-if="$form.email?.invalid"
                    severity="error"
                    size="small"
                    variant="simple"
                    >{{ $form.email.error?.message }}</Message
                  >
                </div>
                <div class="flex flex-col gap-1">
                  <label class="text-black font-medium text-sm" for="password"
                    >Password</label
                  >
                  <InputGroup>
                    <InputGroupAddon
                      :pt="{
                        root: {
                          class: 'bg-neutral-inputBg! text-[#767586]!',
                        },
                      }"
                    >
                      <Icon icon="ic:outline-lock" />
                    </InputGroupAddon>
                    <Password
                      name="password"
                      placeholder="********"
                      :feedback="false"
                      size="small"
                      fluid
                      toggleMask
                      :pt="{
                        pcInputText: {
                          root: {
                            class:
                              'bg-neutral-inputBg! text-black! disabled:bg-secondary-light! disabled:border-neutral-border!',
                          },
                        },
                      }"
                    />
                  </InputGroup>
                  <template v-if="$form.password?.invalid">
                    <Message
                      v-for="(error, index) of $form.password.errors"
                      :key="index"
                      severity="error"
                      size="small"
                      variant="simple"
                      >{{ error.message }}</Message
                    >
                  </template>
                </div>
                <Button
                  type="submit"
                  severity="secondary"
                  label="Login to Atelier"
                  :loading="submitting"
                  :disabled="submitting || !!redirectingTo"
                  class="rounded-lg!"
                />
                <div class="flex justify-center items-center mt-1">
                  <span class="text-sm font-medium text-black">Don't have an account?</span>
                  <Button
                    label="Register"
                    variant="text"
                    class="p-0! ml-1! active:bg-transparent! text-sm! font-bold! text-black! hover:underline!"
                    size="small"
                    @click="router.push('/auth/register')"
                  />
                </div>
              </Form>
            </div>
          </div>
        </template>
        <template #footer>
          <div class="flex flex-col gap-2 w-full pb-4 sm:px-8 sm:pb-8">
            <Divider
              align="center"
              type="solid"
              class="custom-divider"
              :pt="{
                content: {
                  class: 'bg-white! text-black! text-sm! font-medium!',
                },
              }"
            >
              <span>OR CONTINUE WITH</span>
            </Divider>

            <Button
              @click="redirectTo('google')"
              label="Sign in with Google"
              :loading="redirectingTo === 'google'"
              :disabled="submitting || !!redirectingTo"
              variant="outlined"
              severity="contrast"
              :pt="{
                root: {
                  class: 'text-black! hover:text-white!',
                },
              }"
            >
              <template #icon>
                <Icon icon="mdi:google" />
              </template>
            </Button>

            <Button
              @click="redirectTo('github')"
              label="Sign in with Github"
              :loading="redirectingTo === 'github'"
              :disabled="submitting || !!redirectingTo"
              variant="outlined"
              severity="contrast"
              :pt="{
                root: {
                  class: 'text-black! hover:text-white!',
                },
              }"
            >
              <template #icon>
                <Icon icon="mdi:github" />
              </template>
            </Button>
          </div>
        </template>
      </Card>
    </div>
  </div>
</template>

<style scoped>
.custom-divider::before {
  border-block-start: 1px solid #c7c4d7 !important;
}
</style>
