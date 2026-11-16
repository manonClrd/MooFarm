import { BrowserRouter, Routes, Route } from "react-router-dom";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Signin from "./pages/Sign-in";
import Dashboard from "./pages/Dashboard";
// Uncomment these lines as you finish each page:
// import Cow from "./pages/Cow";
// import Research from "./pages/Research";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signin />} />
        <Route path="/dashboard" element={<Dashboard />} />
        {/* <Route path="/cows" element={<Cow />} /> */}
        {/* <Route path="/calvings" element={<Research />} /> */}
      </Routes>
    </BrowserRouter>
  );
}

export default App;