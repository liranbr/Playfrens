import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Route, Routes, Navigate, useParams } from "react-router-dom";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import "./App.css";
import { ToastContainer } from "react-toastify";

const Home = lazy(() => import("@/pages/Home.jsx"));
const Playfrens = lazy(() => import("@/pages/Playfrens.jsx"));
const Login = lazy(() => import("@/pages/Login.jsx"));
const EmailCallback = lazy(() => import("@/pages/EmailCallback.jsx"));
const Contact = lazy(() => import("@/pages/Contact.jsx"));
const Privacy = lazy(() => import("@/pages/Privacy.jsx"));
const NotFound = lazy(() => import("@/pages/NotFound.jsx"));

function ToastRoot() {
    return (
        <ToastContainer
            position="bottom-center"
            autoClose={3000}
            closeButton={false}
            hideProgressBar={true}
            closeOnClick={true}
            pauseOnHover={true}
            draggable={true}
            progress={undefined}
            theme="dark"
            toastClassName="toast-notification"
        />
    );
}

function useScrollbarMeasure() {
    // This measures the width of the user's scrollbar, which varies between OSs and browsers.
    // It then sets this px value as a global CSS variable, used wherever a scrollbar is expected with centered content.
    useEffect(() => {
        function measureScrollbar() {
            const outer = document.createElement("div");
            outer.style.visibility = "hidden";
            outer.style.overflow = "scroll";
            outer.style.position = "absolute";
            outer.style.top = "-9999px";
            document.body.appendChild(outer);
            const inner = document.createElement("div");
            outer.appendChild(inner);

            let width = outer.offsetWidth - inner.offsetWidth;
            if (width > 11) width = 8; // means 'thin scrollbar' CSS hasn't fully loaded when measuring. Let's guess instead of causing shifting through rerenders.
            outer.remove();
            document.documentElement.style.setProperty("--scrollbar-width", `${width}px`);
        }

        measureScrollbar();
        // Measure initially, and re-measure on zoom change. Mounted on the root App().
        let lastRatio = window.devicePixelRatio;
        window.addEventListener("resize", () => {
            if (window.devicePixelRatio !== lastRatio) {
                lastRatio = window.devicePixelRatio;
                measureScrollbar();
            }
        });
    }, []);
}

// /app/<shortId> -> /board/<shortId>
function AppToBoardRedirect() {
    const { shortId } = useParams();
    return <Navigate to={shortId ? `/board/${shortId}` : "/board"} replace />;
}

export default function App() {
    useScrollbarMeasure();

    return (
        <TooltipProvider delayDuration={750}>
            <BrowserRouter>
                <Suspense fallback={null}>
                    <Routes>
                        <Route index element={<Home />} />
                        <Route path="/app/:shortId?" element={<AppToBoardRedirect />} />
                        <Route path="/board/:shortId?" element={<Playfrens />} />
                        <Route path="/board/:shortId/:guestName" element={<Playfrens />} />
                        <Route path="/login" element={<Login />} />
                        <Route path="/login/callback" element={<EmailCallback />} />
                        <Route path="/contact" element={<Contact />} />
                        <Route path="/privacy" element={<Privacy />} />
                        <Route path="*" element={<NotFound />} />
                    </Routes>
                </Suspense>
            </BrowserRouter>
            <ToastRoot />
        </TooltipProvider>
    );
}
