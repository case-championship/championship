"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Scissors, Store, KeyRound, ArrowRight, Copy, Check } from "lucide-react";

type Shop = { id: number; name: string; slug: string; token: string };

export default function Home() {
  const router = useRouter();
  const [mode, setMode] = useState<"register" | "login">("register");
  const [name, setName] = useState("");
  const [token, setToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<Shop | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/shops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create shop");
      setCreated(data.shop);
      localStorage.setItem("bb_token", data.shop.token);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/shops/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Login failed");
      localStorage.setItem("bb_token", data.shop.token);
      router.push("/dashboard");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  function copy(text: string, key: string) {
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 1500);
  }

  const bookingUrl =
    created && typeof window !== "undefined"
      ? `${window.location.origin}/shop/${created.slug}`
      : created
      ? `/shop/${created.slug}`
      : "";

  return (
    <div className="min-h-screen bg-[#faf8f6]">
      <header className="border-b bg-white/70 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1f1a17] text-white">
              <Scissors size={18} />
            </div>
            <span className="text-lg font-semibold tracking-tight text-[#1f1a17]">
              BeautyBook
            </span>
          </div>
          <button
            onClick={() => router.push("/dashboard")}
            className="text-sm text-[#6b625c] hover:text-[#1f1a17] transition-colors"
          >
            Shop dashboard
          </button>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-12 px-6 py-16 lg:grid-cols-2 lg:items-center">
        <div className="space-y-6">
          <p className="inline-flex items-center rounded-full border border-[#e6e0da] bg-white px-3 py-1 text-xs font-medium tracking-wide text-[#6b625c]">
            Booking, made simple
          </p>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight text-[#1f1a17] sm:text-5xl">
            The easiest way for your clients to book.
          </h1>
          <p className="max-w-md text-base leading-7 text-[#6b625c]">
            Create a page for your beauty shop in minutes. Add your masters and services,
            share a link, and let customers book the right time — no back-and-forth messages.
          </p>
          <div className="flex gap-8 pt-4 text-sm text-[#6b625c]">
            <div>
              <div className="text-2xl font-semibold text-[#1f1a17]">1</div>
              <div className="mt-1">Create your shop</div>
            </div>
            <div>
              <div className="text-2xl font-semibold text-[#1f1a17]">2</div>
              <div className="mt-1">Add masters & services</div>
            </div>
            <div>
              <div className="text-2xl font-semibold text-[#1f1a17]">3</div>
              <div className="mt-1">Share your link</div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#e8e2dc] bg-white p-6 shadow-sm sm:p-8">
          {!created ? (
            <>
              <div className="mb-6 flex gap-1 rounded-lg bg-[#f5f2ef] p-1">
                <button
                  onClick={() => { setMode("register"); setError(""); }}
                  className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    mode === "register"
                      ? "bg-white text-[#1f1a17] shadow-sm"
                      : "text-[#6b625c] hover:text-[#1f1a17]"
                  }`}
                >
                  Create a shop
                </button>
                <button
                  onClick={() => { setMode("login"); setError(""); }}
                  className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    mode === "login"
                      ? "bg-white text-[#1f1a17] shadow-sm"
                      : "text-[#6b625c] hover:text-[#1f1a17]"
                  }`}
                >
                  Sign in
                </button>
              </div>

              {mode === "register" ? (
                <form onSubmit={handleRegister} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-[#3d3733]">
                      Shop name
                    </label>
                    <div className="relative">
                      <Store className="absolute left-3 top-1/2 -translate-y-1/2 text-[#a39b94]" size={16} />
                      <input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Bloom Beauty Studio"
                        className="w-full rounded-lg border border-[#ddd6cf] bg-white py-2.5 pl-9 pr-3 text-sm text-[#1f1a17] placeholder:text-[#b5ada6] outline-none focus:border-[#a39b94] focus:ring-2 focus:ring-[#e8e2dc]"
                        required
                      />
                    </div>
                    <p className="mt-2 text-xs text-[#8a827c]">
                      We&apos;ll generate a secure access token and a booking link for you.
                    </p>
                  </div>
                  {error && <p className="text-sm text-[#c44b3f]">{error}</p>}
                  <Button type="submit" disabled={loading} className="w-full h-10 bg-[#1f1a17] text-white hover:bg-[#3a3330] rounded-lg">
                    {loading ? "Creating..." : "Create my shop"}
                    {!loading && <ArrowRight size={16} className="ml-1" />}
                  </Button>
                </form>
              ) : (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-[#3d3733]">
                      Access token
                    </label>
                    <div className="relative">
                      <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 text-[#a39b94]" size={16} />
                      <input
                        value={token}
                        onChange={(e) => setToken(e.target.value)}
                        placeholder="Paste your shop token"
                        className="w-full rounded-lg border border-[#ddd6cf] bg-white py-2.5 pl-9 pr-3 text-sm text-[#1f1a17] placeholder:text-[#b5ada6] outline-none focus:border-[#a39b94] focus:ring-2 focus:ring-[#e8e2dc]"
                        required
                      />
                    </div>
                    <p className="mt-2 text-xs text-[#8a827c]">
                      The token was shown when your shop was created. Keep it private.
                    </p>
                  </div>
                  {error && <p className="text-sm text-[#c44b3f]">{error}</p>}
                  <Button type="submit" disabled={loading} className="w-full h-10 bg-[#1f1a17] text-white hover:bg-[#3a3330] rounded-lg">
                    {loading ? "Signing in..." : "Sign in to dashboard"}
                    {!loading && <ArrowRight size={16} className="ml-1" />}
                  </Button>
                </form>
              )}
            </>
          ) : (
            <div className="space-y-5">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#ecf7ee] text-[#2f7a45]">
                <Check size={22} />
              </div>
              <div>
                <h2 className="text-xl font-semibold text-[#1f1a17]">Your shop is ready</h2>
                <p className="mt-1 text-sm text-[#6b625c]">
                  Save your access token — you&apos;ll need it to manage <span className="font-medium text-[#3d3733]">{created.name}</span>.
                </p>
              </div>

              <div className="space-y-3">
                <div className="rounded-lg border border-[#e8e2dc] bg-[#faf8f6] p-3">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-xs font-medium uppercase tracking-wide text-[#8a827c]">Access token</span>
                    <button
                      onClick={() => copy(created.token, "token")}
                      className="inline-flex items-center gap-1 text-xs text-[#6b625c] hover:text-[#1f1a17]"
                    >
                      {copied === "token" ? <Check size={13} /> : <Copy size={13} />}
                      {copied === "token" ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <code className="block break-all text-sm text-[#1f1a17]">{created.token}</code>
                </div>

                <div className="rounded-lg border border-[#e8e2dc] bg-[#faf8f6] p-3">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-xs font-medium uppercase tracking-wide text-[#8a827c]">Customer booking link</span>
                    <button
                      onClick={() => copy(bookingUrl, "link")}
                      className="inline-flex items-center gap-1 text-xs text-[#6b625c] hover:text-[#1f1a17]"
                    >
                      {copied === "link" ? <Check size={13} /> : <Copy size={13} />}
                      {copied === "link" ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <code className="block break-all text-sm text-[#1f1a17]">{bookingUrl}</code>
                </div>
              </div>

              <Button
                onClick={() => router.push("/dashboard")}
                className="w-full h-10 bg-[#1f1a17] text-white hover:bg-[#3a3330] rounded-lg"
              >
                Go to dashboard <ArrowRight size={16} className="ml-1" />
              </Button>
            </div>
          )}
        </div>
      </main>

      <footer className="border-t py-6 text-center text-xs text-[#8a827c]">
        BeautyBook — a simple booking prototype for beauty shops and their customers.
      </footer>
    </div>
  );
}
