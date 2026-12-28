import z from "zod";

// Without this, zod tries to make code from text, which the Content-Security-Policy in
// nginx.conf reports on every page with a form.
z.config({ jitless: true });

export default z;
