import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HeroShowcase } from "@/components/marketing/hero-showcase";

export default function LandingPage() {
  return (
    <div className="flex flex-col min-h-screen bg-[#060608] text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#060608]/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <span className="h-7 w-7 rounded-lg bg-white text-black flex items-center justify-center text-xs font-bold">
              r
            </span>
            <span>reengn</span>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-3 text-sm">
            <Link
              href="/login"
              className="px-4 py-1.5 rounded-full text-zinc-300 hover:text-white hover:bg-white/[0.06] tactile"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              className="group inline-flex items-center gap-2 rounded-full bg-white text-black pl-4 pr-2 py-1.5 font-medium hover:bg-zinc-200 tactile"
            >
              <span>Get started</span>
              <span className="h-6 w-6 rounded-full bg-black text-white flex items-center justify-center">
                <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <HeroShowcase />
      </main>

      <footer className="px-6 py-8 text-center text-xs text-zinc-500 border-t border-white/[0.06]">
        © {new Date().getFullYear()} reengn · AI-generated realtime video · You
        are responsible for likeness rights
      </footer>
    </div>
  );
}
