import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import MouldsSidebar from './MouldsSidebar';
import MouldsNavbar from './MouldsNavbar';

const MouldsLayout = () => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#f4f7fb] text-[#0f172a] flex font-sans">
      <MouldsSidebar
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
        isMobileOpen={isMobileOpen}
        setIsMobileOpen={setIsMobileOpen}
      />

      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-300 ${
          isCollapsed ? 'lg:pl-20' : 'lg:pl-68'
        }`}
      >
        <MouldsNavbar onOpenMobileSidebar={() => setIsMobileOpen(true)} />

        <main className="flex-1 px-4 pb-6 pt-4 sm:px-6 sm:pt-5 lg:px-7 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default MouldsLayout;
