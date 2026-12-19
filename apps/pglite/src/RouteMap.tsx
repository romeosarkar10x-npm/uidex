export const routes = [
    { name: "North Pier", color: "#63e2c1", path: "M60 131H183L266 48H538", y: 48, via: "Museum" },
    { name: "East Market", color: "#ffbd42", path: "M60 131H538", y: 131, via: "Old Town" },
    { name: "South Bank", color: "#ff8070", path: "M60 131H183L266 214H538", y: 214, via: "Gardens" },
];

export function RouteMap({ latest, train }: { latest: string | undefined; train: string | undefined }) {
    return (
        <svg
            data-component="RouteMap"
            className="rail:block rail:w-full rail:max-h-80 rail:font-mono"
            viewBox="0 0 704 262"
            role="img"
            aria-label={train && latest ? train + " to " + latest : "Routes from Central"}
        >
            <defs>
                <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse">
                    <circle cx="8" cy="8" r="1" fill="#374450" />
                </pattern>
            </defs>
            <path fill="url(#dots)" d="M0 0H704V262H0Z" />
            <path d="M467 -10V67L423 111V166L479 222V272" fill="none" stroke="#233e52" strokeWidth="24" />
            {routes.map(({ name, color, path, y, via }, i) => (
                <g key={name}>
                    <path d={path} stroke={color} fill="none" strokeWidth="7" />
                    <circle cx="330" cy={y} r="7" stroke={color} strokeWidth="4" fill="#121e29" />
                    <text
                        className="rail:max-sm:hidden"
                        x="330"
                        y={y - 17}
                        fill="#d2dbe2"
                        textAnchor="middle"
                        fontSize="15"
                    >
                        {via}
                    </text>
                    <circle
                        cx="538"
                        cy={y}
                        r="11"
                        stroke={color}
                        strokeWidth="5"
                        fill={latest === name ? color : "#121e29"}
                    />
                    <text
                        className="rail:sm:hidden"
                        x="510"
                        y={y - 19}
                        fill={color}
                        fontSize="26"
                        fontWeight="600"
                        textAnchor="middle"
                    >
                        {name}
                    </text>
                    <text className="rail:max-sm:hidden" x="562" y={y + 6} fill={color} fontWeight="600" fontSize="18">
                        {name}
                    </text>
                    <text className="rail:max-sm:hidden" x="507" y={y - 15} fill={color} fontSize="14">
                        0{i + 1}
                    </text>
                </g>
            ))}
            <path d="M60 131H183" stroke="white" strokeWidth="7" />
            <circle cx="60" cy="131" r="14" stroke="white" strokeWidth="6" fill="#121e29" />
            <text
                className="rail:max-sm:text-[26px]"
                x="60"
                y="99"
                textAnchor="middle"
                fontWeight="600"
                fontSize="19"
                fill="white"
            >
                Central
            </text>
            <circle cx="183" cy="131" r="7" fill="white" />
            {routes
                .filter((route) => route.name === latest)
                .map((route) => (
                    <g key={train} fill="#fff" className="rail:motion-reduce:hidden">
                        <animateMotion
                            begin="indefinite"
                            ref={startMotion}
                            dur="2.4s"
                            path={route.path}
                            rotate="auto"
                            fill="freeze"
                        />
                        <rect x="-24" y="-10" width="48" height="20" stroke="#121e29" strokeWidth="3" />
                        <path d="M-17 0H-9M-5 0H3M7 0H16" stroke="#121e29" strokeWidth="7" />
                    </g>
                ))}
        </svg>
    );
}

function startMotion(element: SVGAnimateMotionElement | null) {
    element?.beginElement();
}
