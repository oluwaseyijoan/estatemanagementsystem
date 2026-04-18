"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Shield, Home, Mail, Lock } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleLogin() {
    setLoading(true);
    setError("");

    const { data, error: signInError } =
      await supabase.auth.signInWithPassword({
        email,
        password,
      });

    if (signInError || !data.user) {
      setError(signInError?.message || "Login failed");
      setLoading(false);
      return;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", data.user.id)
      .single();

    if (!profile) {
      setError("Profile error");
      setLoading(false);
      return;
    }

    if (profile.role === "admin") router.push("/admin");
    else if (profile.role === "guard") router.push("/guard");
    else router.push("/resident");

    setLoading(false);
  }

  return (
    <div className="min-h-screen grid md:grid-cols-2 bg-gradient-to-br from-green-50 via-white to-green-100">
      {/* LEFT PANEL */}
      <div className="hidden md:flex flex-col justify-between p-12 bg-green-900 text-white relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-green-800 via-green-900 to-black opacity-90" />

        <div className="relative z-10">
          <div className="flex items-center gap-2">
            <div className="relative">
              <Home className="w-6 h-6 text-green-200" />
              <Shield className="w-4 h-4 text-green-400 absolute -bottom-1 -right-1" />
            </div>
            <h1 className="text-3xl font-bold tracking-tight">EstateOS</h1>
          </div>

          <p className="text-sm text-green-200 mt-2">
            Visitor & security management
          </p>
        </div>

        <div className="relative z-10 space-y-4">
          <p className="text-xl font-medium leading-relaxed">
            Control access.
            <br />
            Track visitors.
            <br />
            Secure your estate.
          </p>
          <p className="text-sm text-green-300">
            Built for modern gated communities.
          </p>
        </div>

        <p className="relative z-10 text-xs text-green-400">
          © {new Date().getFullYear()} EstateOS
        </p>
      </div>

      {/* RIGHT PANEL */}
      <div className="flex items-center justify-center px-6 py-10 relative">
        {/* mobile header */}
        <div className="absolute top-6 left-6 flex items-center gap-2 md:hidden">
          <div className="relative">
            <Home className="w-5 h-5 text-green-700" />
            <Shield className="w-3 h-3 text-green-500 absolute -bottom-1 -right-1" />
          </div>
          <span className="font-semibold text-gray-800">
            Greenland Estate VMS
          </span>
        </div>

        <div className="w-full max-w-sm bg-white/90 backdrop-blur-md rounded-2xl shadow-xl border border-gray-200 p-8">
          <div className="mb-6">
            <h2 className="text-2xl font-semibold text-gray-900">Sign in</h2>
            <p className="text-sm text-gray-500 mt-1">
              Access your dashboard
            </p>
          </div>

          {error && (
            <div className="mb-4 text-sm text-red-600 bg-red-50 border border-red-200 px-4 py-2 rounded-lg">
              {error}
            </div>
          )}

          <div className="space-y-5">
            {/* email */}
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="email"
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full border-b border-gray-300 pl-9 py-3 text-base text-gray-900 placeholder:text-gray-500 outline-none focus:border-green-700 transition"
              />
            </div>

            {/* password */}
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />

              <input
                type={showPassword ? "text" : "password"}
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full border-b border-gray-300 pl-9 pr-16 py-3 text-base text-gray-900 placeholder:text-gray-500 outline-none focus:border-green-700 transition"
              />

              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2 top-1/2 -translate-y-1/2 bg-gray-100 px-3 py-1.5 rounded-md text-xs font-medium text-gray-700 active:scale-95"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>

            {/* button */}
            <button
              onClick={handleLogin}
              disabled={loading}
              className="w-full bg-green-700 text-white py-3 text-sm font-medium rounded-lg hover:bg-green-800 transition active:scale-[0.98]"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </div>

          <p className="text-xs text-gray-400 mt-6 text-center">
            Secure access only
          </p>
        </div>
      </div>
    </div>
  );
}