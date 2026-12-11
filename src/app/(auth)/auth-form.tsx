"use client";
import * as React from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { login, signup } from "@/lib/actions/auth";
import { loginSchema, signupSchema } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Card } from "@/components/ui/misc";

export function LoginForm({ next }: { next?: string }) {
  const [pending, start] = React.useTransition();
  const form = useForm<z.input<typeof loginSchema>>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      const res = await login(values, next);
      if (res && !res.ok) toast.error(res.error);
    }),
  );
  return (
    <Card className="p-5">
      <form onSubmit={onSubmit} className="flex flex-col gap-3.5" noValidate>
        <Field label="Email" error={form.formState.errors.email?.message} htmlFor="email">
          <Input id="email" type="email" autoComplete="email" autoFocus {...form.register("email")} />
        </Field>
        <Field label="Password" error={form.formState.errors.password?.message} htmlFor="password">
          <Input id="password" type="password" autoComplete="current-password" {...form.register("password")} />
        </Field>
        <Button type="submit" variant="primary" size="lg" loading={pending} className="mt-1">
          Sign in
        </Button>
      </form>
      <p className="mt-4 text-center text-xs text-muted">
        New here?{" "}
        <Link href="/signup" className="text-fg underline-offset-2 hover:underline">
          Create an account
        </Link>
      </p>
    </Card>
  );
}

export function SignupForm() {
  const [pending, start] = React.useTransition();
  const form = useForm<z.input<typeof signupSchema>>({ resolver: zodResolver(signupSchema), defaultValues: { name: "", email: "", password: "", timezone: "UTC" } });
  React.useEffect(() => {
    form.setValue("timezone", Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  }, [form]);
  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      const res = await signup(values);
      if (res && !res.ok) {
        if (res.fieldErrors) for (const [k, v] of Object.entries(res.fieldErrors)) form.setError(k as keyof typeof values, { message: v });
        toast.error(res.error);
      }
    }),
  );
  const tz = form.watch("timezone");
  return (
    <Card className="p-5">
      <form onSubmit={onSubmit} className="flex flex-col gap-3.5" noValidate>
        <Field label="Name" error={form.formState.errors.name?.message} htmlFor="name">
          <Input id="name" autoComplete="name" autoFocus {...form.register("name")} />
        </Field>
        <Field label="Email" error={form.formState.errors.email?.message} htmlFor="email">
          <Input id="email" type="email" autoComplete="email" {...form.register("email")} />
        </Field>
        <Field label="Password" error={form.formState.errors.password?.message} hint="At least 8 characters" htmlFor="password">
          <Input id="password" type="password" autoComplete="new-password" {...form.register("password")} />
        </Field>
        <p className="text-[11px] text-faint">Timezone: {tz} · you can change it later in settings.</p>
        <Button type="submit" variant="primary" size="lg" loading={pending}>
          Create account
        </Button>
      </form>
      <p className="mt-4 text-center text-xs text-muted">
        Already have an account?{" "}
        <Link href="/login" className="text-fg underline-offset-2 hover:underline">
          Sign in
        </Link>
      </p>
    </Card>
  );
}
