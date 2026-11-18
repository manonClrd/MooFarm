import { BrowserRouter, Routes, Route } from "react-router-dom";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Signin from "./pages/Sign-in";
import Dashboard from "./pages/Dashboard";
import Cows from "./pages/Cow";
import CowDetail from "./pages/CowDetail";
import Calvings from "./pages/Calving";
import CalvingDetail from "./pages/CalvingDetail";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signin" element={<Signin />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/cows" element={<Cows />} />
        <Route path="/cows/:id" element={<CowDetail />} />
        <Route path="/cows/:id/calvings" element={<CowDetail />} />
        <Route path="/calvings" element={<Calvings />} />
        <Route path="/calvings/:id" element={<CalvingDetail />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;