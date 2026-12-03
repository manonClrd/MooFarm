import { BrowserRouter, Routes, Route } from "react-router-dom";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Signin from "./pages/Sign-in";
import Dashboard from "./pages/Dashboard";
import Cows from "./pages/Cow";
import CowDetail from "./pages/CowDetail";
import CowForm from "./pages/CowForm";
import Calvings from "./pages/Calving";
import CalvingDetail from "./pages/CalvingDetail";
import CalvingForm from "./pages/CalvingForm";
import Team from "./pages/Team";
import Activity from "./pages/Activity";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signin" element={<Signin />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/cows" element={<Cows />} />
        <Route path="/cows/new" element={<CowForm />} />
        <Route path="/cows/:id" element={<CowDetail />} />
        <Route path="/cows/:id/edit" element={<CowForm />} />
        <Route path="/cows/:id/calvings" element={<CowDetail />} />
        <Route path="/calvings" element={<Calvings />} />
        <Route path="/calvings/new" element={<CalvingForm />} />
        <Route path="/calvings/:id" element={<CalvingDetail />} />
        <Route path="/calvings/:id/edit" element={<CalvingForm />} />
        <Route path="/activity" element={<Activity />} />
        <Route path="/team" element={<Team />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
