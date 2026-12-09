import { useNavigate } from "react-router-dom"

export default function EntryPage() {
  const navigate = useNavigate();
  return (
    <div className='flex w-screen h-screen justify-center items-center bg-bg [scrollbar-height:none]'>
      <div className='flex flex-col w-3/9 min-h-125 bg-bg-secondary rounded-xl p-8 shadow-2xl inset-shadow-2xs gap-15'>
        <p>Welcome to EpiTrello</p>
        <div className="flex-col flex w-4/5 h-full gap-8">
          <div className="flex flex-row items-center justify-center">
            <button className='text-text shadow-xs shadow-white gap-2 cursor-pointer bg-bg rounded-2xl hover:scale-[1.20] duration-500 transition-all p-2.5 w-3/6 text-2xl' onClick={() => navigate('/login')}>
              Login
            </button>
          </div>
          <h2 className="flex items-center gap-4 text-xl font-bold
           before:h-px before:flex-1 before:bg-text
           after:h-px after:flex-1 after:bg-text">
            Or
          </h2>
          <div className="flex flex-row items-center justify-center">
            <button className='text-text shadow-xs shadow-white gap-2 cursor-pointer bg-bg rounded-2xl hover:scale-[1.20] duration-500 transition-all p-2.5 w-3/6 text-2xl' onClick={() => navigate('/register')}>
              Register
            </button>
          </div>

        </div>
      </div>
      <div>
      </div>
    </div>
  )
}
