import { BrowserRouter, Routes, Route } from "react-router-dom";
import { RootLayout } from "@/layouts/root-layout";
import { HomePage } from "@/pages/home-page";
import { AboutPage } from "@/pages/about-page";
import { LoginPage } from "@/pages/login-page";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<RootLayout />}>
          <Route index element={<HomePage />} />
          <Route path="about" element={<AboutPage />} />
        </Route>
        <Route path="login" element={<LoginPage />} />
      </Routes>
    </BrowserRouter>
  );
}
