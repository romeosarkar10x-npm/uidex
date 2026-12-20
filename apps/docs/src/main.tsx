import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Link, NavLink, Navigate, Route, Routes, useLocation } from "react-router";
import { ArrowRight, ArrowUpRight, Layers3, Menu, X } from "lucide-react";
import { apps, guides, repository } from "./guides.js";
import illustration from "./database.svg";
import "./style.css";

const label = "docs:font-mono docs:text-xs docs:uppercase docs:tracking-[0.12em]";

function GuideNavigation({ open }: { open: boolean }) {
    return (
        <nav
            id="navigation"
            aria-label="Field guide"
            data-component="GuideNavigation"
            className={`${open ? "docs:block" : "docs:hidden"} docs:md:block docs:border-b docs:md:border-b-0 docs:md:border-r docs:border-rule docs:py-7 docs:md:pt-11 docs:px-5 docs:md:pl-0 docs:md:pr-7`}
        >
            <div className="docs:md:sticky docs:md:top-8">
                <h2 className={label + " docs:mb-4"}>Usage guide</h2>
                {guides.map(({ path, title, icon: Icon }) => (
                    <NavLink
                        key={path}
                        to={path}
                        end
                        className="docs:flex docs:gap-3 docs:items-center docs:min-h-11 docs:my-1 docs:px-3 docs:text-[15px] docs:font-medium docs:hover:bg-lime/50 docs:aria-[current=page]:bg-ink docs:aria-[current=page]:text-paper docs:aria-[current=page]:[&_svg]:text-lime"
                    >
                        <Icon aria-hidden="true" size={18} />
                        {title}
                    </NavLink>
                ))}
                <h2 className={label + " docs:border-t docs:border-rule docs:mt-8 docs:pt-7 docs:mb-3"}>
                    Apps & demos
                </h2>
                {apps.map(([title, path]) => (
                    <a
                        key={path}
                        href={"./" + path + "/"}
                        className="docs:flex docs:items-center docs:justify-between docs:min-h-11 docs:text-[15px] docs:px-3 docs:hover:bg-lime/50"
                    >
                        {title}
                        <ArrowUpRight size={16} aria-hidden="true" />
                    </a>
                ))}
            </div>
        </nav>
    );
}

function GuideArticle({ guide, index }: { guide: (typeof guides)[number]; index: number }) {
    const next = guides[(index + 1) % guides.length];
    return (
        <article data-component="GuideArticle" className="docs:pb-14">
            <header className="docs:relative docs:border-b docs:border-ink docs:pb-8 docs:lg:pr-[35%] docs:lg:min-h-55">
                {index === 0 && (
                    <img
                        className="docs:absolute docs:top-0 docs:right-0 docs:w-[30%] docs:max-w-40 docs:lg:hidden"
                        src={illustration}
                        alt=""
                    />
                )}
                <div className={label + " docs:flex docs:gap-2 docs:items-center"}>
                    <span className="docs:bg-orange docs:border docs:border-ink docs:px-2 docs:py-1">0{index + 1}</span>{" "}
                    / Field guide
                </div>
                <h1 className="docs:text-[clamp(2.6rem,5.2vw,4.9rem)] docs:font-bold docs:leading-[1.04] docs:tracking-[-0.065em] docs:my-5">
                    {guide.title}
                    <span className="docs:text-[#df5120]">.</span>
                </h1>
                <p className="docs:text-lg! docs:leading-[1.5]! docs:mb-0!">{guide.intro}</p>
                <img
                    className="docs:absolute docs:right-0 docs:top-0 docs:w-[33%] docs:lg:top-1/2 docs:lg:-translate-y-1/2 docs:max-lg:hidden"
                    src={illustration}
                    alt=""
                />
            </header>
            {guide.body}
            {next && (
                <Link
                    to={next.path}
                    className="docs:mt-12 docs:flex docs:items-center docs:gap-4 docs:justify-end docs:border-t docs:pt-5 docs:font-bold docs:text-lg docs:hover:underline"
                >
                    <span className={label}>Next</span>
                    {next.title} <ArrowRight aria-hidden="true" size={20} />
                </Link>
            )}
        </article>
    );
}

function FieldGuide() {
    const [open, setOpen] = useState(false);
    const location = useLocation();
    const main = useRef<HTMLElement>(null);
    useEffect(() => {
        document.title = (guides.find((g) => g.path === location.pathname)?.title ?? "Docs") + " · UIDEX Field Guide";
        setOpen(false);
        main.current?.focus({ preventScroll: true });
        window.scrollTo(0, 0);
    }, [location]);
    return (
        <div data-component="FieldGuide" className="docs:rounded-none docs:[&_*]:rounded-none docs:min-h-dvh">
            <header className="docs:bg-lime docs:border-b-2 docs:border-ink">
                <div className="docs:max-w-[1376px] docs:mx-auto docs:px-5 docs:sm:px-10 docs:flex docs:items-center docs:h-17 docs:gap-4">
                    <Link
                        to="/"
                        className="docs:flex docs:items-center docs:gap-2 docs:text-[26px] docs:font-bold docs:tracking-[-0.055em]"
                    >
                        <Layers3 size={34} strokeWidth={2.6} aria-hidden="true" />
                        UIDEX
                    </Link>
                    <span className={label + " docs:hidden docs:sm:block docs:border-l docs:pl-4"}>Documentation</span>
                    <a
                        href={repository}
                        className="docs:ml-auto docs:flex docs:items-center docs:gap-1 docs:min-h-11 docs:hover:underline docs:font-bold"
                    >
                        GitHub <ArrowUpRight size={17} aria-hidden="true" />
                    </a>
                    <button
                        aria-expanded={open}
                        aria-controls="navigation"
                        aria-label="Toggle navigation"
                        onClick={() => {
                            setOpen(!open);
                        }}
                        className="docs:md:hidden docs:size-11 docs:grid docs:place-items-center docs:border"
                    >
                        {open ? <X /> : <Menu />}
                    </button>
                </div>
            </header>
            <div className="docs:max-w-[1376px] docs:mx-auto docs:md:px-10 docs:md:grid docs:md:grid-cols-[267px_minmax(0,1fr)] docs:min-h-[calc(100dvh-70px)]">
                <GuideNavigation open={open} />
                <main
                    tabIndex={-1}
                    ref={main}
                    className="docs:focus:outline-none docs:min-w-0 docs:px-5 docs:sm:px-10 docs:md:pr-0 docs:lg:pl-16 docs:xl:pl-20 docs:max-w-[1020px] docs:pt-8 docs:md:pt-11"
                >
                    <Routes>
                        {guides.map((guide, index) => (
                            <Route
                                path={guide.path}
                                key={guide.path}
                                element={<GuideArticle key={guide.path} guide={guide} index={index} />}
                            />
                        ))}
                        <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                </main>
            </div>
        </div>
    );
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing root");
if (new URLSearchParams(location.search).has("connection")) {
    location.replace("./workspace/" + location.search);
} else {
    createRoot(root).render(
        <HashRouter>
            <FieldGuide />
        </HashRouter>,
    );
}
