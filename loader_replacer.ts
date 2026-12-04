import * as fs from 'fs';

let content = fs.readFileSync('src/components/organisms/AdminPanel.tsx', 'utf8');

const loaderTag = '<div className="flex items-center justify-center h-64"><div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" /></div>';
const skeletonTag = `
    <div className="space-y-6 animate-pulse">
      <div className="h-8 bg-slate-200 rounded w-1/4"></div>
      <div className="h-4 bg-slate-200 rounded w-1/3"></div>
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100/50">
        <div className="space-y-4">
          <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
          <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
          <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
        </div>
      </div>
    </div>
`.trim();

// Single line matches
content = content.replace(/if \(loading\) return <div className="flex items-center justify-center h-64"><div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" \/><\/div>;/g, 
`if (loading) return (${skeletonTag});`);

// Multi line match
content = content.replace(/if \(loading\) return \(\n\s*<div className="flex items-center justify-center h-64">\n\s*<div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" \/>\n\s*<\/div>\n\s*\);/g, 
`if (loading) return (${skeletonTag});`);

fs.writeFileSync('src/components/organisms/AdminPanel.tsx', content);
