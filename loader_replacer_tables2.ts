import * as fs from 'fs';

let content = fs.readFileSync('src/components/organisms/AdminPanel.tsx', 'utf8');

const loaderTag1 = `
             {loading ? (
               <div className="p-20 flex flex-col items-center justify-center space-y-4">
                 <div className="w-8 h-8 border-4 border-slate-200 border-t-primary rounded-full animate-spin" />
                 <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Querying Records...</p>
               </div>
`.trim();

const loaderTag2 = `
        {loading ? (
          <div className="p-20 flex flex-col items-center justify-center space-y-4">
            <div className="w-8 h-8 border-4 border-slate-200 border-t-primary rounded-full animate-spin" />
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Querying Records...</p>
          </div>
`.trim();

const skeletonTag = `
             {loading ? (
               <div className="p-8 space-y-4">
                 {Array(5).fill(0).map((_, i) => (
                   <div key={i} className="h-16 bg-slate-50 rounded-2xl animate-pulse flex items-center px-6 gap-4">
                     <div className="w-10 h-10 bg-slate-200 rounded-xl" />
                     <div className="flex-1 space-y-2">
                       <div className="h-4 bg-slate-200 rounded w-1/3" />
                       <div className="h-3 bg-slate-100 rounded w-1/4" />
                     </div>
                   </div>
                 ))}
               </div>
`.trim();

content = content.replace(loaderTag1, skeletonTag);
content = content.replace(loaderTag1, skeletonTag); // Replace both occurrences
content = content.replace(loaderTag2, skeletonTag.replace('             {loading ? (', '        {loading ? (').replace('             <div className="p-8 space-y-4">', '        <div className="p-8 space-y-4">'));

fs.writeFileSync('src/components/organisms/AdminPanel.tsx', content);
