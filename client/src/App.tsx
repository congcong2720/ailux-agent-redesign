/*
Design reminder for this file:
- The application should open in a bright laboratory-like environment rather than a dark generic dashboard
- Theme defaults must support the Ailux blue system and the layered workbench layout
*/
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Router as WouterRouter, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ProjectProvider } from "./contexts/ProjectContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import DispatchMonitor from "./pages/DispatchMonitor";
import Home from "./pages/Home";
import ExecutionMonitor from "./pages/ExecutionMonitor";

function Router() {
  const basePath = import.meta.env.BASE_URL === "/" ? undefined : import.meta.env.BASE_URL.replace(/\/$/, "");

  return (
    <WouterRouter base={basePath}>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/execution-monitor" component={ExecutionMonitor} />
        <Route path="/execution-monitor/" component={ExecutionMonitor} />
        <Route path="/dispatch-monitor" component={DispatchMonitor} />
        <Route path="/dispatch-monitor/" component={DispatchMonitor} />
        <Route path="/404" component={NotFound} />
        <Route component={NotFound} />
      </Switch>
    </WouterRouter>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <ProjectProvider>
          <TooltipProvider>
            <Toaster richColors />
            <Router />
          </TooltipProvider>
        </ProjectProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
