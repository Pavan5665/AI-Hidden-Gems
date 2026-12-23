"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

import { ACCESS_TOKEN_KEY, API_URL, apiErrorMessage } from "../api-config";

export default function AuthPage() {
  const router = useRouter();

  const [mode, setMode] = useState<"login" | "register">("login");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setSuccess("");
    setLoading(true);

    try {
      if (mode === "register") {
        // ==============================
        // REGISTER
        // ==============================

        const response = await fetch(`${API_URL}/auth/register`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            password,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            apiErrorMessage(data, "Registration failed. Please try again.")
          );
        }

        setSuccess(
          "Registration successful. You can now login with your account."
        );

        setMode("login");
        setName("");
        setPassword("");
      } else {
        // ==============================
        // LOGIN
        // ==============================

        const formData = new URLSearchParams();

        // FastAPI OAuth2PasswordRequestForm expects
        // the email in the "username" field.
        formData.append("username", email.trim());
        formData.append("password", password);

        const response = await fetch(`${API_URL}/auth/login`, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: formData.toString(),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            apiErrorMessage(data, "Invalid email or password.")
          );
        }

        if (!data.access_token) {
          throw new Error("Login succeeded but no access token was received.");
        }

        // Save JWT token
        localStorage.setItem(ACCESS_TOKEN_KEY, data.access_token);

        // Get current user information
        const userResponse = await fetch(`${API_URL}/auth/me`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${data.access_token}`,
          },
        });

        const userData = await userResponse.json();

        if (!userResponse.ok || !userData?.id) {
          localStorage.removeItem(ACCESS_TOKEN_KEY);
          throw new Error("Login succeeded but the user profile could not be loaded.");
        }

        // /auth/me returns the profile directly, not { user: ... }.
        localStorage.setItem("current_user", JSON.stringify(userData));

        // Go back to homepage
        router.push("/");
      }
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  function switchMode(newMode: "login" | "register") {
    setMode(newMode);
    setError("");
    setSuccess("");
    setPassword("");
  }

  return (
    <main className="auth-design min-h-screen bg-[#f4f0e6] text-[#173c2c]">
      <div className="min-h-screen grid lg:grid-cols-2">

        {/* =========================================
            LEFT SIDE
        ========================================= */}
        <section className="hidden lg:flex relative overflow-hidden bg-[#173c2c] text-[#f4f0e6] p-12 xl:p-20">
          <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-[#2d624b] opacity-40" />
          <div className="absolute -bottom-40 -left-32 w-[500px] h-[500px] rounded-full bg-[#244f3c] opacity-50" />

          <div className="relative z-10 flex flex-col justify-between w-full">

            <div>
              <button
                type="button"
                onClick={() => router.push("/")}
                className="flex items-center gap-3"
              >
                <div className="w-11 h-11 rounded-full border border-[#d9c8a4] flex items-center justify-center text-[#d9c8a4] font-bold">
                  HG
                </div>

                <div className="text-left">
                  <p className="text-sm tracking-[0.25em] font-semibold">
                    HIDDEN GEM
                  </p>
                  <p className="text-xs text-[#b9c8bd]">
                    AI Travel Discovery
                  </p>
                </div>
              </button>
            </div>

            <div className="max-w-xl">
              <p className="text-sm uppercase tracking-[0.3em] text-[#d9c8a4] mb-6">
                AI destination intelligence
              </p>

              <h1 className="text-5xl xl:text-7xl font-semibold leading-[0.95] tracking-tight">
                FIND SOMEWHERE
                <br />
                <span className="text-[#d9c8a4]">
                  UNEXPECTED.
                </span>
              </h1>

              <p className="mt-8 text-lg leading-8 text-[#c5d0c8] max-w-lg">
                Discover hidden gems, quiet destinations and
                personalized travel recommendations across India.
              </p>

              <div className="mt-10 flex flex-wrap gap-3">
                <span className="px-4 py-2 rounded-full border border-[#496956] text-sm">
                  2,500 Destinations
                </span>

                <span className="px-4 py-2 rounded-full border border-[#496956] text-sm">
                  AI Personal Matching
                </span>

                <span className="px-4 py-2 rounded-full border border-[#496956] text-sm">
                  Hidden Gems
                </span>
              </div>
            </div>

            <p className="text-sm text-[#8fa497]">
              Explore India beyond the usual places.
            </p>
          </div>
        </section>

        {/* =========================================
            RIGHT SIDE
        ========================================= */}
        <section className="flex items-center justify-center px-6 py-10 sm:px-10">
          <div className="w-full max-w-md">

            {/* Mobile Logo */}
            <div className="lg:hidden mb-10">
              <button
                type="button"
                onClick={() => router.push("/")}
                className="flex items-center gap-3"
              >
                <div className="w-11 h-11 rounded-full bg-[#173c2c] text-[#f4f0e6] flex items-center justify-center font-bold">
                  HG
                </div>

                <div className="text-left">
                  <p className="text-sm tracking-[0.25em] font-bold">
                    HIDDEN GEM
                  </p>
                  <p className="text-xs text-gray-500">
                    AI Travel Discovery
                  </p>
                </div>
              </button>
            </div>

            {/* Header */}
            <div className="mb-8">
              <p className="text-sm uppercase tracking-[0.2em] text-[#8a7650] font-semibold">
                {mode === "login"
                  ? "Welcome back"
                  : "Start discovering"}
              </p>

              <h2 className="mt-3 text-4xl font-semibold tracking-tight">
                {mode === "login"
                  ? "Sign in to Hidden Gem"
                  : "Create your account"}
              </h2>

              <p className="mt-3 text-gray-600 leading-6">
                {mode === "login"
                  ? "Continue your personalized travel discovery."
                  : "Create your profile and get personalized destination recommendations."}
              </p>
            </div>

            {/* Mode Switch */}
            <div className="grid grid-cols-2 bg-[#e7e1d3] p-1 rounded-2xl mb-7">
              <button
                type="button"
                onClick={() => switchMode("login")}
                className={`py-3 rounded-xl text-sm font-semibold transition ${
                  mode === "login"
                    ? "bg-[#173c2c] text-white shadow"
                    : "text-[#526056]"
                }`}
              >
                Login
              </button>

              <button
                type="button"
                onClick={() => switchMode("register")}
                className={`py-3 rounded-xl text-sm font-semibold transition ${
                  mode === "register"
                    ? "bg-[#173c2c] text-white shadow"
                    : "text-[#526056]"
                }`}
              >
                Register
              </button>
            </div>

            {/* Error */}
            {error && (
              <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            {/* Success */}
            {success && (
              <div className="mb-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
                {success}
              </div>
            )}

            {/* Form */}
            <form
              onSubmit={handleSubmit}
              className="space-y-5"
            >

              {/* Name */}
              {mode === "register" && (
                <div>
                  <label
                    htmlFor="name"
                    className="block text-sm font-semibold mb-2"
                  >
                    Full Name
                  </label>

                  <input
                    id="name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your name"
                    required
                    className="w-full rounded-xl border border-[#d5d0c5] bg-white px-4 py-3.5 outline-none transition focus:border-[#173c2c] focus:ring-2 focus:ring-[#173c2c]/10"
                  />
                </div>
              )}

              {/* Email */}
              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-semibold mb-2"
                >
                  Email Address
                </label>

                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  autoComplete="email"
                  className="w-full rounded-xl border border-[#d5d0c5] bg-white px-4 py-3.5 outline-none transition focus:border-[#173c2c] focus:ring-2 focus:ring-[#173c2c]/10"
                />
              </div>

              {/* Password */}
              <div>
                <label
                  htmlFor="password"
                  className="block text-sm font-semibold mb-2"
                >
                  Password
                </label>

                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === "register"
                      ? "Minimum 6 characters"
                      : "Enter your password"
                  }
                  required
                  minLength={6}
                  autoComplete={
                    mode === "register"
                      ? "new-password"
                      : "current-password"
                  }
                  className="w-full rounded-xl border border-[#d5d0c5] bg-white px-4 py-3.5 outline-none transition focus:border-[#173c2c] focus:ring-2 focus:ring-[#173c2c]/10"
                />
              </div>

              {/* Submit */}
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#173c2c] px-5 py-4 text-white font-semibold transition hover:bg-[#24513c] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading
                  ? mode === "login"
                    ? "Signing in..."
                    : "Creating account..."
                  : mode === "login"
                    ? "Sign In"
                    : "Create Account"}
              </button>
            </form>

            {/* Footer */}
            <div className="mt-8 text-center">
              <button
                type="button"
                onClick={() => router.push("/")}
                className="text-sm text-gray-500 hover:text-[#173c2c] transition"
              >
                ← Back to Hidden Gem
              </button>
            </div>

          </div>
        </section>
      </div>
    </main>
  );
}