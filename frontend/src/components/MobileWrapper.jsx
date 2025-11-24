function MobileWrapper({ children }) {
  return (
  <>
   <div className='hidden md:flex w-screen h-screen bg-red-500 text-white p-4 text-center flex-col items-center justify-center'>
        <h1 className='text-xl'>
          This is visible only on medium and larger screens.
        </h1>
      </div>

      <div className='block md:hidden w-screen h-screen text-white text-center'>
        {children}
      </div></>
  );
}

export default MobileWrapper;