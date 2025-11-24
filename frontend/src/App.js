import { BrowserRouter, Route, Routes } from 'react-router-dom';
import MobileWrapper from './components/MobileWrapper';
import { RoleProvider } from './context/RoleContext';
import Dashboard from './pages/Dashboard';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Navigation from './pages/Navigation';
// import './App.css';

function Home() {
  return (
    <>
      <MobileWrapper children={<Landing />} />
    </>
  );
}


function App() {
  return (
    <RoleProvider>    <BrowserRouter>

      <Routes>
        <Route path="/" element={<Home />} />
         <Route path="/login" element={<Login />} />
         <Route path="/dashboard" element={<Dashboard /> } />
         <Route path="/navigation" element={<Navigation />} />
      </Routes>

    </BrowserRouter>
    </RoleProvider> 

  );
}

export default App;
